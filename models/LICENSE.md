# body.bin: license and credits

`body.bin` is licensed under [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/).
This applies to the model file only, not to the code of the app.

It is adapted from:

- **Z-Anatomy**, the open source atlas of anatomy, CC BY-SA 4.0. https://www.z-anatomy.com,
  files from https://github.com/LluisV/Z-Anatomy (commit `6c7f9016`)
- **BodyParts3D**, © The Database Center for Life Science, CC BY 4.0
  (Z-Anatomy cites it as CC BY-SA 2.1 Japan). https://dbarchive.biosciencedbc.jp/en/bodyparts3d/,
  head skin taken from the packed version in https://github.com/ashemag/human-atlas

Changes: selected visible muscles, bones and skin areas; kept the left half (the app mirrors it);
moved and smoothed head, hands and feet; reduced the number of triangles; removed hidden surfaces;
added muscle groups and precomputed light; packed into a compact binary format.
Everything is reproducible with `tools/build-body.mjs`.

The figure is simplified and meant for training overviews, not for medical use.
