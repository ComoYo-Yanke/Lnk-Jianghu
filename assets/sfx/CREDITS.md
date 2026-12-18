# 音效素材出处与许可（CREDITS）

游戏内音效由「程序化合成引擎（WebAudio，原创）」与「CC0 / 公共领域真实录音采样」分层叠加而成。
采样以 base64 内嵌在 `js/sfx_data.js` 中（原始采样不入库），可经 `js/audio.js` 的 `SFX_DATA` 映射回下表。
除特别标注 CC-BY 的 2 条外，其余全部为 **CC0 1.0（公有领域奉献，无需署名）**。

## CC0 1.0 / 公共领域

| 素材包 | 作者 / 出处 | 许可 | 用到的声音 |
| --- | --- | --- | --- |
| Impact Sounds | Kenney · https://kenney.nl/assets/impact-sounds | CC0 1.0 | 拳肉闷响 / 重击 / 石板 / 木 / 金属 / 玻璃 / 矿石 / 钟 / 脚步（木、草、雪、石） |
| RPG Audio | Kenney · https://kenney.nl/assets/rpg-audio | CC0 1.0 | 刀切破空、抽刃、衣袂、翻页、铜钱、木门吱呀、金属罐回响 |
| Interface Sounds | Kenney · https://kenney.nl/assets/interface-sounds | CC0 1.0 | 纸页、卷轴、界面点击、磬音确认、落地滴答 |
| 20 Sword Sound Effects (Attacks and Clashes) | StarNinjas · https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes | CC0 1.0 | 刀剑破空「铮」音、刀剑相击 |
| RPG Sound Pack | artisticdude · https://opengameart.org/content/rpg-sound-pack | CC0 1.0 | 抽刃清鸣、金属护甲回响 |
| Swishes Sound Pack | artisticdude · https://opengameart.org/content/swishes-sound-pack | CC0 1.0 | 轻/重挥砍破风 |
| 3 Melee Sounds | remaxim / qubodup · https://opengameart.org/content/3-melee-sounds | CC0 1.0 | 重挥破空 |
| 7 Eating Crunches | StarNinjas · https://opengameart.org/content/7-eating-crunches | CC0 1.0 | 骨裂 / 碎脆 |
| 35 Wooden Cracks/Hits/Destructions | Independent.nu (qubodup) · https://opengameart.org/content/35-wooden-crackshitsdestructions | CC0 1.0 | 木裂碎击 |
| 8 Wet Squish/Slurp Impacts | Independent.nu (qubodup) · https://opengameart.org/content/8-wet-squish-slurp-impacts | CC0 1.0 | 湿墨溅裂 |
| Various Sound Effects | Spring Spring · https://opengameart.org/content/various-sound-effects-0 | CC0 1.0 | 极低频重爆（crush）、碎石崩裂（break_stone） |
| Earthquake and Open Sesame | mieki256 · https://opengameart.org/content/earthquake-and-open-sesame | CC0 1.0 | 地震震波（shake） |
| 80 CC0 Creature SFX | rubberduck · https://opengameart.org/content/80-cc0-creature-sfx | CC0 1.0 | 魔物咆哮、沉重踏地 |
| Monster or Beast Sounds | pauliuw · https://opengameart.org/content/monster-or-beast-sounds | CC0 1.0 | 低吼（Boss / 龙吟底层） |
| Random SFX | Ecrivain · https://opengameart.org/content/random-sfx | CC0 1.0 | 巨兽长鸣（TRex Moan → 龙吟） |
| Rain Loopable | Ylmir · https://opengameart.org/content/rain-loopable | CC0 1.0 | 第一幕细雨环境循环 |
| Wind Whoosh Loop | 见 https://opengameart.org/content/wind-whoosh-loop | CC0 1.0 | 第二幕风雪环境循环 |
| The Roar Of A Tiger | archive.org · https://archive.org/details/thw-roar-of-a-tiger_202206 | CC0 1.0 | 墨虎虎啸 |
| Versilian Community Sample Library (VCSL) | sgossner · https://github.com/sgossner/VCSL | CC0 1.0 | Dan Tranh 越南筝（古筝音色）五声音阶拨弦、大锣、铜磬手铃、木鱼 / 木块、大鼓（太鼓 / 战鼓）、闷框鼓（印章） |

## 需要署名（CC-BY）

| 素材 | 作者 / 出处 | 许可 | 用途 |
| --- | --- | --- | --- |
| Horse Gallop Loop | 录音 Alan McKinney (alanmcki)，循环剪辑 AntumDeluge · https://opengameart.org/content/horse-gallop-loop | CC-BY 3.0 | 铁笔大招墨马踏阵的马蹄声 |
| Zebra Whinny | 视频 Peet J van Eeden，剪辑 AntumDeluge · https://opengameart.org/content/zebra-whinny | CC-BY 4.0 | 墨马嘶鸣 |

## 引擎与第三方

- **three.js r160** — MIT License（`vendor/THREE_LICENSE`）
- **Electron** — MIT License（仅桌面打包版包含）
