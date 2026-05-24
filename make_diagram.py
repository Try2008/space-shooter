from PIL import Image, ImageDraw, ImageFont
import os

W, H = 900, 1200
BG = (10, 12, 30)
img = Image.new("RGB", (W, H), BG)
draw = ImageDraw.Draw(img)

# Try to get a font
try:
    font_lg = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 17)
    font_md = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 13)
    font_sm = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 11)
except:
    font_lg = ImageFont.load_default()
    font_md = font_lg
    font_sm = font_lg

# ── helpers ──────────────────────────────────────────────────
def box(x, y, w, h, fill, border, text, font=font_md, text_color=(255,255,255), radius=10):
    draw.rounded_rectangle([x, y, x+w, y+h], radius=radius, fill=fill, outline=border, width=2)
    lines = text.split('\n')
    line_h = 18
    total = len(lines) * line_h
    ty = y + (h - total) // 2
    for line in lines:
        bbox = draw.textbbox((0,0), line, font=font)
        tw = bbox[2] - bbox[0]
        draw.text((x + (w - tw)//2, ty), line, fill=text_color, font=font)
        ty += line_h

def diamond(cx, cy, rw, rh, fill, border, text, font=font_sm):
    pts = [(cx, cy-rh), (cx+rw, cy), (cx, cy+rh), (cx-rw, cy)]
    draw.polygon(pts, fill=fill, outline=border)
    # border line width hack
    for off in [(-1,0),(1,0),(0,-1),(0,1)]:
        draw.polygon([(p[0]+off[0], p[1]+off[1]) for p in pts], outline=border)
    lines = text.split('\n')
    line_h = 16
    total = len(lines)*line_h
    ty = cy - total//2
    for line in lines:
        bbox = draw.textbbox((0,0), line, font=font)
        tw = bbox[2] - bbox[0]
        draw.text((cx - tw//2, ty), line, fill=(255,255,255), font=font)
        ty += line_h

def arrow(x1, y1, x2, y2, color=(120,140,200)):
    draw.line([(x1,y1),(x2,y2)], fill=color, width=2)
    # arrowhead
    import math
    angle = math.atan2(y2-y1, x2-x1)
    size = 8
    for da in [0.4, -0.4]:
        ax = x2 - size*math.cos(angle-da)
        ay = y2 - size*math.sin(angle-da)
        draw.line([(x2,y2),(int(ax),int(ay))], fill=color, width=2)

def label(x, y, text, color=(180,220,255)):
    draw.text((x, y), text, fill=color, font=font_sm)

# ── color palette ─────────────────────────────────────────────
C_MENU    = (30, 40, 90)
C_PLAY    = (20, 70, 40)
C_PAUSE   = (60, 50, 10)
C_OVER    = (80, 20, 20)
C_EVENT   = (40, 20, 70)
C_DIAMOND = (50, 30, 80)
C_BORDER_MENU  = (80, 100, 220)
C_BORDER_PLAY  = (40, 200, 100)
C_BORDER_PAUSE = (220, 180, 40)
C_BORDER_OVER  = (220, 60, 60)
C_BORDER_EVT   = (160, 80, 220)
C_BORDER_DIA   = (180, 100, 255)
ARROW = (100, 160, 255)

cx = W // 2   # 450
BW = 220      # box width
BH = 46       # box height

# ── Title ──────────────────────────────────────────────────────
draw.text((cx-160, 14), "SPACE SHOOTER — Game Logic Flow", fill=(180,200,255), font=font_lg)

# ── 1. MENU ────────────────────────────────────────────────────
y0 = 55
box(cx-BW//2, y0, BW, BH, C_MENU, C_BORDER_MENU, "MENU\n(menu state)", font=font_md)
arrow(cx, y0+BH, cx, y0+BH+18, ARROW)
label(cx+6, y0+BH+4, "Start")

# ── 2. INIT GAME ───────────────────────────────────────────────
y1 = y0+BH+18
box(cx-BW//2, y1, BW, BH, C_PLAY, C_BORDER_PLAY, "Init Game\nscore=0, lives=3, wave=1", font=font_sm)
arrow(cx, y1+BH, cx, y1+BH+18, ARROW)

# ── 3. Spawn Wave ──────────────────────────────────────────────
y2 = y1+BH+18
box(cx-BW//2, y2, BW, BH, C_PLAY, C_BORDER_PLAY, "Spawn Wave\n(40 enemies, 4 rows x 10 cols)", font=font_sm)
arrow(cx, y2+BH, cx, y2+BH+18, ARROW)

# ── 4. GAME LOOP ───────────────────────────────────────────────
y3 = y2+BH+18
box(cx-BW//2-10, y3, BW+20, BH+6, C_PLAY, C_BORDER_PLAY, "GAME LOOP  (60fps)\nupdate(dt)  →  draw()", font=font_sm)

# sub-bullets beside the loop box
sx = cx + BW//2 + 20
sy = y3 + 4
sub_items = [
  "• Player moves (←→)",
  "• Player shoots (Space)",
  "• Enemies move & shoot",
  "• Boss moves & fires",
  "• Power-ups fall",
  "• Particles update",
]
for item in sub_items:
    draw.text((sx, sy), item, fill=(160,200,160), font=font_sm)
    sy += 16

arrow(cx, y3+BH+6, cx, y3+BH+6+16, ARROW)

# ── 5. CHECK COLLISIONS ────────────────────────────────────────
y4 = y3+BH+6+16
box(cx-BW//2, y4, BW, BH, C_EVENT, C_BORDER_EVT, "Check Collisions", font=font_md)

# branches from collisions
bx_l = cx - 260
bx_r = cx + 160
by_branch = y4 + BH + 26

# left branch: bullet hits enemy
draw.line([(cx, y4+BH),(cx, by_branch-10)], fill=ARROW, width=2)
draw.line([(cx, by_branch-10),(bx_l+80, by_branch-10)], fill=ARROW, width=2)
draw.line([(bx_l+80, by_branch-10),(bx_l+80, by_branch)], fill=ARROW, width=2)
box(bx_l, by_branch, 160, 42, C_EVENT, C_BORDER_EVT, "Bullet hits Enemy\n→ score + explosion\n→ maybe power-up", font=font_sm)

# right branch: enemy hits player
draw.line([(cx, by_branch-10),(bx_r+80, by_branch-10)], fill=ARROW, width=2)
draw.line([(bx_r+80, by_branch-10),(bx_r+80, by_branch)], fill=ARROW, width=2)
box(bx_r, by_branch, 160, 42, C_OVER, C_BORDER_OVER, "Enemy hits Player\n→ lives--\n→ invincible 2.5s", font=font_sm)

# merge back
arrow(bx_l+80, by_branch+42, bx_l+80, by_branch+42+16, ARROW)
draw.line([(bx_l+80, by_branch+58),(cx, by_branch+58)], fill=ARROW, width=2)
arrow(bx_r+80, by_branch+42, bx_r+80, by_branch+42+16, ARROW)
draw.line([(bx_r+80, by_branch+58),(cx, by_branch+58)], fill=ARROW, width=2)
arrow(cx, by_branch+58, cx, by_branch+58+10, ARROW)

# ── 6. Diamond: lives > 0? ─────────────────────────────────────
y5 = by_branch + 58 + 10
diamond(cx, y5+36, 110, 36, C_DIAMOND, C_BORDER_DIA, "lives > 0?")

# NO → Game Over
arrow(cx+110, y5+36, cx+160, y5+36, ARROW)
label(cx+112, y5+24, "NO")
box(cx+160, y5+12, 130, 46, C_OVER, C_BORDER_OVER, "GAME OVER\n(save hi-score)", font=font_sm)
# from gameover → menu
arrow(cx+225, y5+58, cx+225, y5+90, ARROW)
draw.line([(cx+225, y5+90),(cx+BW//2+10, y5+90)], fill=ARROW, width=2)

y6 = y5 + 72 + 18

# YES → check enemies
arrow(cx, y5+72, cx, y5+72+16, ARROW)
label(cx+4, y5+75, "YES")

# ── 7. Diamond: all enemies dead? ──────────────────────────────
y7 = y5+72+16
diamond(cx, y7+36, 120, 36, C_DIAMOND, C_BORDER_DIA, "All enemies\ndead?")

# YES → next wave / boss
arrow(cx+120, y7+36, cx+180, y7+36, ARROW)
label(cx+122, y7+24, "YES")
box(cx+180, y7+10, 150, BH+8, C_PLAY, C_BORDER_PLAY, "Next Wave\nwave % 5 == 0?\n→ BOSS FIGHT\nelse Spawn Wave", font=font_sm)

# NO → loop back
# arrow downward then left back to game loop
arrow(cx, y7+72, cx, y7+72+16, ARROW)
label(cx+4, y7+75, "NO")

# pause diamond
y8 = y7+72+16
diamond(cx, y8+28, 100, 28, C_DIAMOND, C_BORDER_DIA, "Pause\npressed?")
arrow(cx+100, y8+28, cx+155, y8+28, ARROW)
label(cx+102, y8+16, "YES")
box(cx+155, y8+6, 120, 40, C_PAUSE, C_BORDER_PAUSE, "PAUSED\n(Esc / P)", font=font_sm)
# resume arrow
arrow(cx+155+60, y8+46, cx+155+60, y8+62, ARROW)
label(cx+155+4, y8+48, "Resume")

arrow(cx, y8+56, cx, y8+56+16, ARROW)
label(cx+4, y8+59, "NO")

# loop back arrow
y_loop_back = y8+56+16
draw.line([(cx, y_loop_back),(30, y_loop_back)], fill=ARROW, width=2)
draw.line([(30, y_loop_back),(30, y3+BH//2)], fill=ARROW, width=2)
arrow(30, y3+BH//2, cx-BW//2-10, y3+BH//2, ARROW)
label(34, y_loop_back-14, "next frame")

# ── Player power-up side panel ──────────────────────────────────
px = 20
py = y2
draw.rounded_rectangle([px, py, px+170, py+200], radius=8, fill=(20,20,50), outline=(100,80,180), width=2)
draw.text((px+10, py+8), "Power-ups", fill=(200,160,255), font=font_md)
items = [
  ("🔫 Double", "3 bullets/shot"),
  ("⚡ Rapid",  "2x fire rate"),
  ("🛡️ Shield", "absorb 1 hit"),
  ("❤️ Life",   "+1 life"),
  ("💣 Bomb",   "clear all enemies"),
]
iy = py + 34
for name, desc in items:
    draw.text((px+10, iy), name, fill=(220,200,255), font=font_sm)
    draw.text((px+10, iy+14), desc, fill=(150,150,200), font=font_sm)
    iy += 34

# ── Enemy types side panel ─────────────────────────────────────
ex = W - 195
ey = y2
draw.rounded_rectangle([ex, ey, ex+175, ey+160], radius=8, fill=(20,20,50), outline=(60,160,100), width=2)
draw.text((ex+10, ey+8), "Enemy Types", fill=(100,220,140), font=font_md)
etypes = [
  ("Row 1-2: Basic",  "10 pts  HP:1  green"),
  ("Row 3: Medium",   "20 pts  HP:1  orange"),
  ("Row 4: Heavy",    "40 pts  HP:2  purple"),
  ("Wave ×5: BOSS",   "500 pts  heavy fire"),
]
ey2 = ey + 34
for name, desc in etypes:
    draw.text((ex+10, ey2), name, fill=(180,240,180), font=font_sm)
    draw.text((ex+10, ey2+14), desc, fill=(130,180,130), font=font_sm)
    ey2 += 36

img.save("/home/user/space-shooter/game_flow.png")
print("saved")
