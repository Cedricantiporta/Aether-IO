# 3D asset credits

- Characters (Barbarian, Mage, Ranger, Knight, Rogue_Hooded) and rig animations
  (Rig_Medium_General, Rig_Medium_MovementBasic): **KayKit – Adventurers Character Pack**
  by Kay Lousberg — https://kaylousberg.com/game-assets — released under CC0 1.0.
- Skeletons (`skeletons.glb`: warrior / mage / rogue with their weapons and shields): **KayKit – Skeletons Character Pack** by Kay Lousberg — CC0 1.0. Converted by `art/tools/bake_skeletons.mjs`.
- Trees (tree_oak, tree_palm, tree_pineDefaultA/B): **Kenney** — https://kenney.nl — CC0 1.0.

- Nature models (`nature_qt.glb`: common / pine / twisted / dead trees, bushes, flowers, ferns, grass, clover, mushrooms, pebbles, rocks): **Quaternius** — Stylized Nature MegaKit — https://quaternius.com — CC0 1.0. Converted by `art/blender/quaternius_nature.py`.

- Weapons, shields and bows (`weapons.glb`): **KayKit** – Adventurers + Skeletons packs (Kay Lousberg) and **Quaternius** – Medieval Weapons Pack (https://quaternius.com), all CC0 1.0. Built by `art/tools/weapons_glb.mjs`.
- Structures and props (`kk_props.glb`: chests, crates, barrels, walls, pillars, torches, banners, rubble, spike tile; graves, fences, arch, bones, shrine; stone tower base, wheelbarrow):
  **KayKit** Dungeon Remastered, Halloween Bits and Medieval Hexagon Pack by Kay Lousberg, https://github.com/KayKit-Game-Assets, CC0 1.0. Built by `art/tools/build_kk_props.mjs`.
- Regular monsters (`creatures/monsters_v1.bin`: blobs, orcs, demons, ghosts, dragon, wolf and others, with their animations): **Quaternius** — Ultimate Monsters (and the animated wolf from the animals pack) — https://quaternius.com — CC0 1.0. Converted by `art/tools/bake_monsters.mjs`.
- Pets (`creatures/pets_v1.bin`, with their animations), all CC0 1.0, converted by `art/tools/bake_pets.mjs` (+ `pet_recipes.mjs`: recoloured, chibi proportions, new eyes and accessories added in code):
  **Quaternius** — Ultimate Monsters (blob, bat, dragon, phoenix, owl, golem, crystal golemling, demigod, sprite), animated animals (fox, wolf), Animal Pack Vol.2 (cat, https://opengameart.org) and Animated Fish Pack (whale, https://opengameart.org/content/animated-fish);
  **KayKit** — Dungeon Remastered chest (mimic).

- Glacius the Frost Wyrm (`render/wyrmMesh.ts`, bundled): **Low Poly Ice Dragon** by xTerryx, https://opengameart.org/content/low-poly-ice-dragon, CC0 1.0. Converted by `art/tools/bake_ice_dragon.py`.

- Slime King and Ignar (`creatures/bosses_v1.bin`): **Quaternius** — Ultimate Monsters (spiky blob, demon), CC0 1.0, with crowns, horns, armour and weapons added by `art/tools/boss_extras.mjs`. Baked by `art/tools/bake_monsters.mjs --bosses`.

Sourced via the `hearthling` npm package (which credits KayKit and Kenney).
Everything else not listed here (enemies, bosses, projectiles, VFX, buildings, terrain) is procedurally generated in code.
