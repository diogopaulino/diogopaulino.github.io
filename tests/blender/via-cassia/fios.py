# Compacta as mechas de cabelo em WebP.
import os, cv2, numpy as np
from PIL import Image
F=cv2.imread(os.environ['VIA_WORK'] + '/out/fios.png',cv2.IMREAD_UNCHANGED); Image.fromarray(F).save(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../labs/via-cassia/assets/fios.webp'),'WEBP',quality=88,method=6,exact=True)
