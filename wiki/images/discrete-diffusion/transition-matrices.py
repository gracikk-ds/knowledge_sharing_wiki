"""Annotated transition matrices: uniform vs absorbing (one token).
Column-stochastic convention (columns sum to 1), matches lecture 13.
Render with ~/anaconda3/bin/python (has matplotlib + Cyrillic DejaVu Sans).
"""
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle

beta = 0.3
K = 4  # 3 real symbols + 1 special (mask for absorbing, 4th symbol for uniform)

# Uniform: Q = (1-beta) I + beta U,  U_ij = 1/K
U = np.full((K, K), 1.0 / K)
Q_uni = (1 - beta) * np.eye(K) + beta * U

# Absorbing: Q = (1-beta) I + beta e_m 1^T,  mask = last state (index 3)
E = np.zeros((K, K))
E[K - 1, :] = 1.0  # mask row gets all the leaked mass
Q_abs = (1 - beta) * np.eye(K) + beta * E

labels_uni = ["s1", "s2", "s3", "s4"]
labels_abs = ["s1", "s2", "s3", "[M]"]

fig, axes = plt.subplots(1, 2, figsize=(11, 5.2))

for ax, Q, labels, title in [
    (axes[0], Q_uni, labels_uni, "Uniform"),
    (axes[1], Q_abs, labels_abs, "Absorbing"),
]:
    im = ax.imshow(Q, cmap="Blues", vmin=0, vmax=1)
    ax.set_xticks(range(K)); ax.set_xticklabels(labels)
    ax.set_yticks(range(K)); ax.set_yticklabels(labels)
    ax.set_xlabel(r"из $x_{t-1}$  (столбец)")
    ax.set_ylabel(r"в $x_t$")
    ax.set_title(title, fontsize=13, pad=10)
    for i in range(K):
        for j in range(K):
            v = Q[i, j]
            ax.text(j, i, f"{v:.2f}", ha="center", va="center",
                    color="white" if v > 0.55 else "black", fontsize=11)
    # outline the diagonal (stay-as-yourself)
    for d in range(K):
        ax.add_patch(Rectangle((d - 0.5, d - 0.5), 1, 1, fill=False,
                               edgecolor="#444", lw=1.0, ls=":"))

# highlight the absorbing column + mask row
axes[1].add_patch(Rectangle((K - 1 - 0.5, -0.5), 1, K, fill=False,
                            edgecolor="#c0392b", lw=2.5))
axes[1].text(K - 1, -0.85, "[M] поглощает", ha="center", va="bottom",
             color="#c0392b", fontsize=10)
axes[1].add_patch(Rectangle((-0.5, K - 1 - 0.5), K - 1, 1, fill=False,
                            edgecolor="#e67e22", lw=2.0))

fig.suptitle(r"Матрица переходов одного токена $Q_t$  ($\beta=0.3$, столбцы в сумме 1)",
             fontsize=14, y=0.99)
cbar = fig.colorbar(im, ax=axes, fraction=0.025, pad=0.04)
cbar.set_label("вероятность перехода")
fig.savefig("/Users/user014/vault/45-ML/attachments/discrete-diffusion/transition-matrices.png",
            dpi=130, bbox_inches="tight")
print("saved transition-matrices.png")
