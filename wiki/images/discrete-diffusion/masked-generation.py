"""How masked diffusion generates: iterative parallel unmasking with remasking.
A token canvas crystallizes from all-[MASK] to full text: structure first
(function words), then content, then specifics; low-confidence tokens get
remasked so the model can change its mind.
Render with ~/anaconda3/bin/python.
"""
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle

L = 10  # positions
steps = 5  # rows (sampling steps)

M = "[M]"
final = ["the", "small", "cat", "sat", "on", "the", "warm", "mat", "at", "night"]

# state per (step, pos): (text, kind) kind in {mask, new, kept, remask, lowconf}
grid = [[None] * L for _ in range(steps)]

def fill(step, mapping):
    for p in range(L):
        grid[step][p] = mapping.get(p)

# step 0: all masked
fill(0, {p: (M, "mask") for p in range(L)})
# step 1: function / structure words appear first
s1_new = {0: "the", 4: "on", 5: "the", 8: "at"}
row1 = {p: (M, "mask") for p in range(L)}
for p, w in s1_new.items():
    row1[p] = (w, "new")
fill(1, row1)
# step 2: content words; pos 6 revealed but WRONG + low confidence ("cold")
row2 = dict(row1)
for p in row1:
    if row1[p][1] == "new":
        row2[p] = (row1[p][0], "kept")
s2_new = {2: ("cat", "new"), 3: ("sat", "new"), 7: ("mat", "new"),
          9: ("night", "new"), 6: ("cold", "lowconf")}
row2.update(s2_new)
fill(2, row2)
# step 3: remask the low-confidence pos 6; reveal "small"
row3 = {}
for p in range(L):
    t, k = row2[p]
    row3[p] = (t, "kept") if k in ("new", "kept") else (t, k)
row3[6] = (M, "remask")
row3[1] = ("small", "new")
fill(3, row3)
# step 4: re-reveal pos 6 as "warm" (model changed its mind); done
row4 = {}
for p in range(L):
    t, k = row3[p]
    row4[p] = (t, "kept") if k in ("new", "kept") else (t, k)
row4[6] = ("warm", "new")
fill(4, row4)

colors = {
    "mask": "#e8e8e8",
    "new": "#a9dfbf",      # green: revealed this step
    "kept": "#d6eaf8",     # light blue: already revealed, stable
    "lowconf": "#f9e79f",  # yellow: revealed but low confidence
    "remask": "#f5b7b1",   # red: pushed back to mask
}
txtcol = {"mask": "#888", "new": "#145a32", "kept": "#1b4f72",
          "lowconf": "#7d6608", "remask": "#922b21"}

fig, ax = plt.subplots(figsize=(11, 5.4))
cw, ch = 1.0, 1.0
for s in range(steps):
    yrow = (steps - 1 - s)  # step 0 at top
    for p in range(L):
        t, k = grid[s][p]
        ax.add_patch(Rectangle((p, yrow), cw, ch, facecolor=colors[k],
                               edgecolor="white", lw=2))
        ax.text(p + 0.5, yrow + 0.5, t, ha="center", va="center",
                color=txtcol[k], fontsize=10,
                fontweight="bold" if k in ("new", "remask") else "normal")
    ax.text(-0.25, yrow + 0.5, f"шаг {s}", ha="right", va="center", fontsize=10)

# annotate the change-of-mind on position 6
ax.annotate("низкая уверенность", xy=(6.5, (steps - 1 - 2) + 1.0),
            xytext=(7.6, (steps - 1 - 2) + 1.9), fontsize=9, color="#7d6608",
            arrowprops=dict(arrowstyle="->", color="#7d6608"))
ax.annotate("ре-маскируем", xy=(6.5, (steps - 1 - 3) + 1.0),
            xytext=(7.8, (steps - 1 - 3) + 1.7), fontsize=9, color="#922b21",
            arrowprops=dict(arrowstyle="->", color="#922b21"))
ax.annotate("передумали: warm", xy=(6.5, (steps - 1 - 4) + 0.5),
            xytext=(7.9, (steps - 1 - 4) - 0.4), fontsize=9, color="#145a32",
            arrowprops=dict(arrowstyle="->", color="#145a32"))

ax.set_xlim(-1.6, L + 2.8)
ax.set_ylim(-0.9, steps + 0.4)
ax.set_aspect("equal")
ax.axis("off")
ax.set_title("Генерация: холст из [M] кристаллизуется в текст\n"
             "структура (the, on, at) сначала, потом смысл, потом детали; "
             "неуверенные позиции ре-маскируются",
             fontsize=12.5, pad=12)

# legend
from matplotlib.patches import Patch
leg = [Patch(facecolor=colors["mask"], label="[M] (замаскировано)"),
       Patch(facecolor=colors["new"], label="раскрыто на этом шаге"),
       Patch(facecolor=colors["kept"], label="раскрыто ранее"),
       Patch(facecolor=colors["lowconf"], label="низкая уверенность"),
       Patch(facecolor=colors["remask"], label="ре-маскировано")]
ax.legend(handles=leg, loc="lower center", ncol=5, fontsize=8.5,
          bbox_to_anchor=(0.5, -0.12), frameon=False)

fig.savefig("/Users/user014/vault/45-ML/attachments/discrete-diffusion/masked-generation.png",
            dpi=130, bbox_inches="tight")
print("saved masked-generation.png")
