# Presentation notes

Status: finished, waiting for the author's review. Nothing is committed.

## Checked facts
- All README numbers match the notebook outputs saved in commit `f7ce64f` (outputs were removed from later versions).
- AUROC: leather 1.0000 (124 test images), bottle 1.0000 (83), transistor 0.9300 (100), mean 0.9767. Good training images: 245 / 209 / 213.
- Depth part is broken: `astype(np.uint8)` turns 0..1 float photos into black frames. In `photos/image.png` the five "RGB Input" panels have a maximum brightness of 0 or 1 out of 255. AbsRel 1.4624 (100 images) is the score of a model that saw black frames, not the quality of Depth Anything V2.
- Heatmaps can be recovered from `photos/image-1.png` (overlay = half photo + half jet). Each map is scaled to its own maximum, so red in one image cannot be compared with red in another.
- Hottest point is inside the true defect mask in 5 of the 6 defective examples. Miss: the first transistor.
- 0.0236 s per image is measured without `cuda.synchronize()`: treat as preliminary.

## Materials and rights
- Example pictures are only about 277 x 277 px.
- MVTec AD: CC BY-NC-SA 4.0, credit and same licence needed.
- NYU Depth V2: no clear licence found. Do not use the "Hardware Ground Truth" column.
- Only author in git: Artur Zavistovskyi.

- Fonts: Big Shoulders Stencil and Barlow, both SIL OFL 1.1, cut to Latin letters.

## Idea A: Inspect the Inspector
An inspection bench. Blue ink = normal, red ink = defect, black = no information. The ruler at the bottom is the progress bar.
The author agreed to show the black photo mistake. README was corrected at the author's request; notebook and photos are unchanged.

Scenes (about 7:40 in total):
1. Good or broken? The viewer stamps a part
2. The viewer sorts nine parts
3. How do you teach "broken" with no examples? 667 good photos
4. Every square looks for its twin (the threads are a drawing)
5. What does not fit stands up, the viewer sets the limit
6. Do broken parts score higher? AUROC as rulers
7. The transistor of scene 1: the machine pointed at the wrong place
8. Two maps: the messy one is good
9. Five rooms, the same glow
10. Wrong by 146%: the photo was black
11. One line turned off the light, and the advice
12. What we can sign and what we cannot
13. The bench again: one defect found, ours. Link, QR, credits

Relief: the map covers only the central 224/256 of the photo, because the DINOv2 processor crops it. The README figure stretches it over the full photo.

## How to rebuild and test
- `python scripts/build_presentation.py` collects data and pictures, `--shots` also draws thumbnails and the cover.
- `python -m pytest tests/test_presentation.py`. The screen test needs Playwright and Microsoft Edge.
- `img/qr.svg` was made once with segno and holds the repository address.

## Next
- README has the button and the cover. The author commits and switches on GitHub Pages (branch main, folder /docs).
- After the depth fix is run: update scenes 10, 11 and 12.
