#!/usr/bin/env python3
"""每日古典浅读 — 桌面启动器

启动 Flask 服务器，打开浏览器，创建系统托盘图标。
右键菜单：打开今日课程 / 退出。
"""

import sys
import threading
import time
import webbrowser

from config import HOST, PORT

URL = f"http://{HOST}:{PORT}"


def start_flask():
    from app import app
    app.run(host=HOST, port=PORT, debug=False, use_reloader=False)


def create_icon():
    from PIL import Image, ImageDraw

    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rectangle([12, 8, 52, 56], fill="#2c2416")
    draw.line([32, 8, 32, 56], fill="#c04040", width=2)
    draw.ellipse([22, 20, 42, 40], outline="#f5f0e8", width=2)
    return img


def setup_tray():
    try:
        import pystray
    except ImportError:
        print("pystray not installed, running without tray icon")
        print("Press Ctrl+C to quit")
        return None

    icon = create_icon()

    def on_open(icon_item, item):
        webbrowser.open(URL)

    def on_quit(icon_item, item):
        icon_item.stop()

    menu = pystray.Menu(
        pystray.MenuItem("打开今日课程", on_open, default=True),
        pystray.MenuItem("退出", on_quit),
    )

    tray = pystray.Icon("chinese_classics", icon, "每日古典浅读", menu)
    return tray


def main():
    print(f"\n{'='*50}")
    print("  每日古典浅读")
    print(f"  服务地址: {URL}")
    print(f"  按 Ctrl+C 退出")
    print(f"{'='*50}\n")

    flask_thread = threading.Thread(target=start_flask, daemon=True)
    flask_thread.start()

    import urllib.request
    import urllib.error
    for _ in range(30):
        try:
            urllib.request.urlopen(URL)
            break
        except (urllib.error.URLError, ConnectionRefusedError):
            time.sleep(0.5)
    else:
        print("警告: 服务器可能未正常启动")

    webbrowser.open(URL)

    tray = setup_tray()
    if tray:
        tray.run()
    else:
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            print("\n再见！")

    sys.exit(0)


if __name__ == "__main__":
    main()
