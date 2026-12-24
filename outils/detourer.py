"""Détoure une image de monstre dessinée sur fond magenta et la range, légère, dans images/monstres.

    python3 outils/detourer.py image.jpg nom-du-monstre
    python3 outils/detourer.py image.jpg nom-de-l-objet objets

Le fond (#FF00FF) devient transparent, la teinte magenta des bords est retirée, l'image est recadrée
et ramenée à 384 pixels au plus, en WebP. Il faut Pillow et numpy.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

TAILLE = 384
BAS, HAUT = 60, 150  # à quel point un pixel est magenta : en dessous il reste, au-dessus il disparaît


def detourer(source, nom, dossier="monstres"):
    image = np.asarray(Image.open(source).convert('RGB')).astype(np.int32)
    r, g, b = image[..., 0], image[..., 1], image[..., 2]
    magenta = np.minimum(r, b) - g
    alpha = np.clip((HAUT - magenta) * 255 // (HAUT - BAS), 0, 255)
    # Sur les bords, ce qui reste de magenta est ramené vers le vert du pixel.
    trop = np.clip(magenta, 0, None)
    rvb = np.stack([r - trop, g, b - trop], axis=-1)
    sortie = Image.fromarray(np.dstack([rvb, alpha]).clip(0, 255).astype(np.uint8), 'RGBA')
    sortie = sortie.crop(sortie.getchannel('A').point(lambda a: 255 if a > 24 else 0).getbbox())
    sortie.thumbnail((TAILLE, TAILLE), Image.LANCZOS)
    cible = Path(__file__).resolve().parent.parent / "images" / dossier / f"{nom}.webp"
    sortie.save(cible, 'WEBP', quality=80, method=6)
    return cible


if __name__ == '__main__':
    if len(sys.argv) not in (3, 4):
        sys.exit(__doc__)
    chemin = detourer(*sys.argv[1:])
    print(chemin, chemin.stat().st_size, 'octets')
