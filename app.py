import json
from datetime import date

from flask import Flask, jsonify, render_template, request

from config import CONTENT_FILE, HOST, PORT, USER_DATA_FILE

app = Flask(__name__)

# ── In-memory caches ──────────────────────────────────────────────

_curriculum = None       # ordered list of all lessons
_lessons_by_id = None    # {id: lesson}
_search_index = None     # [(lesson, search_text)]

_user_data = None        # cached user_data dict, written through on save


def _init_content():
    global _curriculum, _lessons_by_id, _search_index
    if _curriculum is None:
        with open(CONTENT_FILE, "r", encoding="utf-8") as f:
            _curriculum = json.load(f)
        _lessons_by_id = {l["id"]: l for l in _curriculum}
        _search_index = [
            (l, f"{l['title']} {l.get('source','')} {l.get('original','')} "
                f"{l.get('translation','')} {l.get('explanation','')} "
                f"{l.get('historical_context','')} {l.get('story','')}")
            for l in _curriculum
        ]


def _init_user():
    global _user_data
    if _user_data is None:
        with open(USER_DATA_FILE, "r", encoding="utf-8") as f:
            _user_data = json.load(f)


def save_user_data():
    with open(USER_DATA_FILE, "w", encoding="utf-8") as f:
        json.dump(_user_data, f, ensure_ascii=False, indent=2)


def _lesson_idx(lesson_id):
    """Return (lesson, index) for a lesson id, or (None, -1)."""
    lesson = _lessons_by_id.get(lesson_id)
    if lesson is None:
        return None, -1
    return lesson, _curriculum.index(lesson)


# ── Routes ────────────────────────────────────────────────────────


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/today")
def api_today():
    _init_content()
    _init_user()

    lesson_id = _user_data.get("current_lesson_id", _curriculum[0]["id"])
    lesson = _lessons_by_id.get(lesson_id, _curriculum[0])

    today = date.today().isoformat()
    changed = False

    if _user_data.get("last_read_date") != today:
        _user_data["last_read_date"] = today
        changed = True

    daily = _user_data.setdefault("daily_history", {})
    if daily.get(today) != lesson["id"]:
        daily[today] = lesson["id"]
        changed = True

    if changed:
        save_user_data()

    _, idx = _lesson_idx(lesson["id"])
    return jsonify({"lesson": lesson, "progress": {"current": idx + 1, "total": len(_curriculum)}})


@app.route("/api/lesson/<lesson_id>")
def api_lesson(lesson_id):
    _init_content()
    lesson, idx = _lesson_idx(lesson_id)
    if lesson is None:
        return jsonify({"error": "课程不存在"}), 404

    prev_id = _curriculum[idx - 1]["id"] if idx > 0 else None
    next_id = _curriculum[idx + 1]["id"] if idx < len(_curriculum) - 1 else None

    _init_user()
    is_favorited = lesson_id in _user_data.get("favorites", [])

    return jsonify({
        "lesson": lesson,
        "prev_id": prev_id,
        "next_id": next_id,
        "is_favorited": is_favorited
    })


@app.route("/api/curriculum")
def api_curriculum():
    _init_content()
    _init_user()

    completed = set(_user_data.get("completed_lessons", []))
    current = _user_data.get("current_lesson_id", _curriculum[0]["id"])

    volumes = []
    current_volume = None
    for lesson in _curriculum:
        vol_name = lesson["volume"]
        if current_volume is None or current_volume["name"] != vol_name:
            current_volume = {"name": vol_name, "lessons": [], "completed": 0, "total": 0}
            volumes.append(current_volume)
        entry = {
            "id": lesson["id"],
            "title": lesson["title"],
            "lesson_number": lesson["lesson_number"],
            "completed": lesson["id"] in completed,
            "is_current": lesson["id"] == current
        }
        current_volume["lessons"].append(entry)
        current_volume["total"] += 1
        if entry["completed"]:
            current_volume["completed"] += 1

    return jsonify({
        "volumes": volumes,
        "total_lessons": len(_curriculum),
        "total_completed": len(completed)
    })


@app.route("/api/volume/<volume_name>")
def api_volume(volume_name):
    _init_content()
    _init_user()

    completed = set(_user_data.get("completed_lessons", []))
    result = []
    for lesson in _curriculum:
        if lesson["volume"] == volume_name:
            result.append({
                "id": lesson["id"],
                "title": lesson["title"],
                "lesson_number": lesson["lesson_number"],
                "original": lesson.get("original", ""),
                "completed": lesson["id"] in completed
            })
    return jsonify({"volume": volume_name, "lessons": result})


@app.route("/api/progress")
def api_progress():
    _init_content()
    _init_user()

    completed = _user_data.get("completed_lessons", [])
    total = len(_curriculum)
    done = len(completed)
    return jsonify({
        "current_lesson_id": _user_data.get("current_lesson_id", _curriculum[0]["id"]),
        "completed_count": done,
        "total": total,
        "percentage": round(done / total * 100, 1) if total > 0 else 0
    })


@app.route("/api/complete/<lesson_id>", methods=["POST"])
def api_complete(lesson_id):
    _init_content()
    _init_user()

    lesson, idx = _lesson_idx(lesson_id)
    if lesson is None:
        return jsonify({"error": "课程不存在"}), 404

    completed = set(_user_data.get("completed_lessons", []))
    completed.add(lesson_id)
    _user_data["completed_lessons"] = list(completed)

    if idx < len(_curriculum) - 1:
        _user_data["current_lesson_id"] = _curriculum[idx + 1]["id"]

    save_user_data()
    return jsonify({"ok": True, "next_id": _user_data["current_lesson_id"]})


@app.route("/api/favorites", methods=["GET"])
def api_favorites_get():
    _init_content()
    _init_user()

    fav_ids = set(_user_data.get("favorites", []))
    result = []
    for fav_id in fav_ids:
        lesson = _lessons_by_id.get(fav_id)
        if lesson:
            result.append({
                "id": lesson["id"],
                "title": lesson["title"],
                "volume": lesson["volume"],
                "source": lesson.get("source", ""),
                "original": lesson.get("original", "")[:100]
            })
    return jsonify(result)


@app.route("/api/favorites", methods=["POST"])
def api_favorites_add():
    _init_content()
    _init_user()

    data = request.get_json()
    lesson_id = data.get("lesson_id", "")
    if lesson_id not in _lessons_by_id:
        return jsonify({"error": "课程不存在"}), 404

    favs = set(_user_data.get("favorites", []))
    favs.add(lesson_id)
    _user_data["favorites"] = list(favs)
    save_user_data()
    return jsonify({"ok": True, "favorited": True})


@app.route("/api/favorites", methods=["DELETE"])
def api_favorites_remove():
    _init_content()
    _init_user()

    data = request.get_json()
    lesson_id = data.get("lesson_id", "")
    favs = set(_user_data.get("favorites", []))
    favs.discard(lesson_id)
    _user_data["favorites"] = list(favs)
    save_user_data()
    return jsonify({"ok": True, "favorited": False})


@app.route("/api/history")
def api_history():
    _init_content()
    _init_user()

    history = _user_data.get("daily_history", {})
    result = []
    for date_str, lesson_id in sorted(history.items(), reverse=True):
        lesson = _lessons_by_id.get(lesson_id)
        if lesson:
            result.append({
                "date": date_str,
                "lesson_id": lesson_id,
                "title": lesson["title"],
                "volume": lesson["volume"]
            })
    return jsonify(result)


@app.route("/api/search")
def api_search():
    q = request.args.get("q", "").strip()
    if not q:
        return jsonify([])

    _init_content()
    ql = q.lower()
    results = []
    for lesson, text in _search_index:
        if ql in text.lower():
            results.append({
                "id": lesson["id"],
                "title": lesson["title"],
                "volume": lesson["volume"],
                "source": lesson.get("source", ""),
                "snippet": lesson.get("original", "")[:150] + "..."
            })
            if len(results) >= 20:
                break
    return jsonify(results)


@app.route("/api/goto/<lesson_id>", methods=["POST"])
def api_goto(lesson_id):
    _init_content()
    if lesson_id not in _lessons_by_id:
        return jsonify({"error": "课程不存在"}), 404

    _init_user()
    _user_data["current_lesson_id"] = lesson_id
    save_user_data()
    return jsonify({"ok": True})


@app.route("/api/reset", methods=["POST"])
def api_reset():
    global _user_data
    _init_content()
    _init_user()

    _user_data["current_lesson_id"] = _curriculum[0]["id"]
    _user_data["completed_lessons"] = []
    _user_data["daily_history"] = {}
    _user_data["favorites"] = []
    save_user_data()
    return jsonify({"ok": True})


if __name__ == "__main__":
    app.run(host=HOST, port=PORT, debug=False)
