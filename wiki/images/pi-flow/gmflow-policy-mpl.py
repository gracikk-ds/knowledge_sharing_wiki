"""Precise matplotlib diagram of the GMFlow mechanism (consistent geometry, no GPT wander)."""
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

np.random.seed(0)
centers = np.array([[-1.45, 1.35], [1.55, 0.15], [-1.35, -1.55]])   # mu_1, mu_2, mu_3 (FIXED everywhere)
COL = ["#E74C3C", "#3B7DD8", "#E59A1C"]
ORANGE = "#E67E22"
GREEN = "#27AE60"
blobs = np.vstack([c + 0.32 * np.random.randn(280, 2) for c in centers])   # faint data context


def base(ax):
    ax.scatter(blobs[:, 0], blobs[:, 1], s=3, c="#dddddd", alpha=0.55, lw=0)
    ax.set_aspect("equal"); ax.set_xlim(-3, 3); ax.set_ylim(-3, 3)
    ax.set_xticks([]); ax.set_yticks([])
    for sp in ax.spines.values():
        sp.set_edgecolor("#cccccc")


def candidates(ax, weights, highlight=None):
    for k in range(3):
        col = GREEN if highlight == k else COL[k]
        ax.scatter(*centers[k], s=140 + 1700 * weights[k], c=col, alpha=0.85,
                   edgecolors="k", lw=1.2, zorder=5)
        ax.text(centers[k, 0] + 0.2, centers[k, 1] + 0.2, fr"$\mu_{k+1}$", fontsize=13, zorder=6)


def star(ax, xt):
    ax.scatter(*xt, marker="*", s=320, c=ORANGE, edgecolors="k", lw=1, zorder=8)
    ax.text(xt[0] + 0.14, xt[1] - 0.05, r"$x_t$", fontsize=13, color=ORANGE, zorder=8)


def arrow(ax, frm, to, color=ORANGE):
    ax.annotate("", xy=to, xytext=frm, arrowprops=dict(arrowstyle="-|>", color=color, lw=2.6))


t = 0.5
A_prior = np.array([0.45, 0.32, 0.23])

fig, ax = plt.subplots(2, 3, figsize=(15, 10))

# --- Panel 1: prior ---
base(ax[0, 0]); candidates(ax[0, 0], A_prior)
ax[0, 0].set_title("1. Prior: сеть выдала кандидатов\nразмер точки = вес $A_k$", fontsize=12)

# --- Panel 2: Bayes re-weight at x_t ---
base(ax[0, 1])
xt = np.array([-0.55, 0.95])
ghosts = (1 - t) * centers                                   # expected x_t per candidate
candidates(ax[0, 1], A_prior)
for k in range(3):
    ax[0, 1].scatter(*ghosts[k], s=70, facecolors="none", edgecolors=COL[k], lw=1.6, zorder=4)
    ax[0, 1].plot([xt[0], ghosts[k, 0]], [xt[1], ghosts[k, 1]], "--", c="#999", lw=1, zorder=3)
star(ax[0, 1], xt)
ax[0, 1].text(ghosts[0, 0] - 0.35, ghosts[0, 1] + 0.28, "близко ✓", fontsize=10, color=GREEN)
ax[0, 1].text(ghosts[1, 0] + 0.05, ghosts[1, 1] + 0.2, "далеко", fontsize=9, color="#888")
ax[0, 1].text(0.5, 2.55, r"пустой кружок = ожидание $(1{-}t)\mu_k$", fontsize=9, ha="center", color="#555")
ax[0, 1].set_title(r"2. В точке $x_t$: Bayes перевешивает" + "\n" + r"ближе ожидание $\to$ тяжелее", fontsize=12)

# --- Panel 3: velocity ---
base(ax[0, 2])
A_post = np.array([0.7, 0.16, 0.14])
candidates(ax[0, 2], A_post, highlight=0)
E = A_post @ centers
star(ax[0, 2], xt)
ax[0, 2].scatter(*E, s=130, c=GREEN, edgecolors="k", lw=1, zorder=7)
ax[0, 2].text(E[0] + 0.12, E[1] - 0.05, r"$E[x_0|x_t]$", fontsize=11, color=GREEN)
arrow(ax[0, 2], xt, E)
ax[0, 2].text((xt[0] + E[0]) / 2 + 0.15, (xt[1] + E[1]) / 2 - 0.25, r"скорость $\pi$", fontsize=11, color=ORANGE)
ax[0, 2].set_title(r"3. Скорость целит в $E[x_0|x_t]$" + "\n" + "= среднее перевзвешенных кандидатов", fontsize=12)

# --- Bottom: robustness ---
def robust(axx, xt, winner, w, title):
    base(axx); candidates(axx, w, highlight=winner)
    Erob = w @ centers
    star(axx, xt)
    axx.scatter(*Erob, s=110, c=GREEN, edgecolors="k", lw=1, zorder=7)
    arrow(axx, xt, Erob)
    axx.set_title(title, fontsize=12)

robust(ax[1, 0], np.array([-0.75, 0.65]), 0, np.array([0.78, 0.12, 0.10]),
       r"A. $x_t$ у моды 1 $\to$ целим в $\mu_1$")
robust(ax[1, 1], np.array([0.85, 0.05]), 1, np.array([0.12, 0.78, 0.10]),
       r"B. снесло к моде 2 $\to$ целим в $\mu_2$")
ax[1, 2].axis("off")
ax[1, 2].text(0.0, 0.5,
              "Робастность:\nразное положение $x_t$\n→ разные веса\n→ разная скорость.\n\n"
              "Один forward сети,\nдальше всё пересчитывается\nбез сети, на каждом подшаге.",
              fontsize=12.5, va="center")

fig.suptitle(r"GMFlow: смесь кандидатов пересчитывается под $x_t$ (Bayes)", fontsize=16, y=0.99)
fig.tight_layout(rect=[0, 0, 1, 0.965])
fig.savefig("/tmp/piflow_dev/gmflow_mechanism.png", dpi=120, bbox_inches="tight")
print("saved gmflow_mechanism.png")
