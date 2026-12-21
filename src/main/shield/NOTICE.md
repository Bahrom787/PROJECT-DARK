# Aether Shield filter data

`filters.json` is built by `scripts/build-shield-filters.mjs` from the EasyList repository
(https://github.com/easylist/easylist); the commit and date are stored in the file.

- **EasyList** (advertising) and **EasyPrivacy** (tracking), by The EasyList authors
  (https://easylist.to/). Licensed under the GNU General Public License v3 or the Creative
  Commons Attribution-ShareAlike 3.0 Unported licence, at the user's choice; Aether uses them
  under **CC BY-SA 3.0** (https://creativecommons.org/licenses/by-sa/3.0/).

Changes made: only rules that block or allow a whole domain (`||example.com^`, optionally with
`$third-party`) are kept; every other rule is left out. The adapted data in `filters.json` is
distributed under CC BY-SA 3.0. Aether's own code stays under its MIT licence.

When the user updates the lists in Settings, Aether downloads the current EasyList and
EasyPrivacy from easylist.to on that computer and applies the same conversion.
