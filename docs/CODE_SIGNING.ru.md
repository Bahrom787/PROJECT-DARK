# Цифровая подпись Aether Browser

Сейчас Aether ничем не подписан. Сборки CI для Windows не подписаны, сборки CI для macOS
подписаны «ad-hoc» (без сертификата) и не прошли нотаризацию Apple. Поэтому Windows показывает
предупреждение SmartScreen, а macOS блокирует первый запуск. Эта инструкция объясняет, что нужно,
чтобы релиз был подписан по-настоящему. Сертификаты, пароли и ключи никогда не кладутся в
репозиторий: только в секреты окружения `release` на GitHub или на компьютер того, кто собирает.

Механизм уже готов: [release.yml](../.github/workflows/release.yml) передаёт electron-builder
секреты `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` и
`APPLE_TEAM_ID`, если они заданы. Без них сборка проходит, но остаётся неподписанной.

## Windows

### Что купить или оформить

Есть два пути.

1. **Облачная подпись Microsoft Artifact Signing** (раньше называлась Trusted Signing). Ключ
   хранится у Microsoft, файл сертификата не нужен. Кто может её оформить (страны, частные лица
   или только компании) и сколько она стоит, смотрите на сайте Microsoft перед покупкой: эти
   условия меняются.
2. **Сертификат OV или EV от удостоверяющего центра** (DigiCert, Sectigo, SSL.com и другие).
   Новые сертификаты выдаются только на аппаратном токене или в облачном HSM, поэтому
   скачать их как `.pfx` и положить в секрет GitHub обычно нельзя.

SmartScreen: по документации electron-builder, Microsoft больше не даёт EV-сертификатам
мгновенного доверия, OV и EV считаются одинаково. Первое время после выпуска пользователи
могут видеть «неизвестный издатель», пока у файлов не накопится репутация загрузок.

### Как подключить

**Облачная подпись (тип `azure`).** В `electron-builder.yml` в раздел `win` добавить:

```yaml
win:
  azureSignOptions:
    publisherName: 'CN=Ваше имя или компания, O=..., C=UZ'
    endpoint: https://<регион>.codesigning.azure.net/
    codeSigningAccountName: <имя аккаунта подписи>
    certificateProfileName: <имя профиля сертификата>
```

и задать секреты окружения `release`: `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`,
`AZURE_CLIENT_SECRET`. Их нужно добавить и в `env` шага сборки в `release.yml`. Имена полей
проверены по electron-builder 26.18.1, который стоит в проекте; после обновления
electron-builder сверьте их заново.

**Сертификат-файл `.pfx` (если удостоверяющий центр его выдал).** Секреты окружения
`release`: `CSC_LINK` (файл в base64) и `CSC_KEY_PASSWORD`. Больше ничего менять не нужно.

**Токен или HSM.** Подпись идёт на машине с токеном (`win.sign.type: hsm` на Windows или
`pkcs11` на macOS/Linux), а не в GitHub Actions. Это отдельная настройка, её делают под
конкретный токен.

### Как проверить

На Windows: правый клик по `Aether-Browser-2.1.0-setup.exe` → Свойства → «Цифровые подписи».
Там должно быть ваше имя и действующая метка времени. В PowerShell:

```powershell
Get-AuthenticodeSignature .\Aether-Browser-2.1.0-setup.exe | Format-List
```

`Status` должен быть `Valid`.

## macOS

### Что нужно

1. Платное членство в Apple Developer Program.
2. Сертификат **Developer ID Application** (не «Mac App Store»), экспортированный из
   «Связки ключей» в `.p12` с паролем.
3. Для нотаризации один из способов входа:
   - ключ App Store Connect API: `APPLE_API_KEY` (файл `.p8`), `APPLE_API_KEY_ID`,
     `APPLE_API_ISSUER` (рекомендуется для CI);
   - Apple ID: `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` (пароль приложения, не основной
     пароль Apple ID), `APPLE_TEAM_ID`.

Hardened Runtime для нотаризации обязателен. В `electron-builder.yml` он уже включён
(`hardenedRuntime: true`), права для JIT, камеры и микрофона заданы в
`build/entitlements.mac.plist`. Сборка `ci.yml` выключает Hardened Runtime только для тестовых
ad-hoc сборок; подписанный релиз из `release.yml` собирается с ним.

### Как подключить

Секреты окружения `release`: `CSC_LINK` (`.p12` в base64), `CSC_KEY_PASSWORD` и способ входа
для нотаризации из списка выше. Сейчас `release.yml` передаёт вариант с Apple ID; для ключа API
добавьте в `env` переменные `APPLE_API_KEY`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`.

Если для Windows и macOS разные сертификаты, используйте `WIN_CSC_LINK` /
`WIN_CSC_KEY_PASSWORD` для Windows и `CSC_LINK` / `CSC_KEY_PASSWORD` для macOS.

### Как проверить

```bash
codesign --verify --deep --strict --verbose=2 "/Applications/Aether Browser.app"
spctl --assess --type execute --verbose "/Applications/Aether Browser.app"
xcrun stapler validate "Aether-Browser-2.1.0-mac-arm64.dmg"
```

`spctl` должен ответить `accepted` и `source=Notarized Developer ID`.

## Чего не делать

- Не хранить сертификаты, пароли и ключи в репозитории, в `electron-builder.yml` или в логах.
- Не просить пользователей отключать SmartScreen, Gatekeeper или выполнять
  `xattr -cr` / `spctl --master-disable`, чтобы запустить приложение.
- Не писать в релизе, что он подписан или нотаризован, пока это не видно в журнале сборки и
  проверками выше.

Источники: документация electron-builder по
[подписи для Windows](https://www.electron.build/docs/features/code-signing/code-signing-win)
и [нотаризации macOS](https://www.electron.build/docs/notarization), проверено 21.12.2026.
