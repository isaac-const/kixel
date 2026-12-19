#!/bin/sh
# Instala o Kixel como app de computador (Linux), só para o usuário atual, sem sudo.
# Usa o Electron do sistema (electron43, electron42 ou electron). Para tirar: desktop/desinstalar.sh
set -e
cd "$(dirname "$0")/.."
EL=$(command -v electron43 || command -v electron42 || command -v electron || true)
[ -n "$EL" ] || { echo "Falta o Electron. No Arch: sudo pacman -S electron   (ou: npm i -g electron)"; exit 1; }
npm run build >/dev/null
D="$HOME/.local/share/kixel-desktop"
rm -rf "$D"; mkdir -p "$D" "$HOME/.local/bin" "$HOME/.local/share/applications" "$HOME/.local/share/mime/packages" "$HOME/.local/share/icons/hicolor/512x512/apps" "$HOME/.local/share/icons/hicolor/scalable/apps"
cp -r dist "$D/dist"; cp desktop/main.cjs cli/kixel.mjs "$D/"; cp public/icon-512.png "$D/icon.png"
printf '{ "name": "kixel", "productName": "Kixel", "desktopName": "kixel.desktop", "version": "%s", "main": "main.cjs" }\n' "$(node -p 'require("./package.json").version')" > "$D/package.json"
# --ozone-platform=x11: no Wayland o Electron do sistema fica sem placa de vídeo (sem WebGL2); pelo XWayland funciona
printf '#!/bin/sh\nexec "%s" --ozone-platform=x11 "%s" "$@"\n' "$EL" "$D" > "$HOME/.local/bin/kixel"
printf '#!/bin/sh\nexec node "%s/kixel.mjs" "$@"\n' "$D" > "$HOME/.local/bin/kixel-cli"
chmod +x "$HOME/.local/bin/kixel" "$HOME/.local/bin/kixel-cli"
cp public/icon-512.png "$HOME/.local/share/icons/hicolor/512x512/apps/kixel.png"
cp public/mark.svg "$HOME/.local/share/icons/hicolor/scalable/apps/kixel.svg"
cat > "$HOME/.local/share/applications/kixel.desktop" <<D
[Desktop Entry]
Type=Application
Name=Kixel
GenericName=Editor de pixel art
Comment=Pixel art numa tela infinita
Exec=$HOME/.local/bin/kixel %f
Icon=kixel
Terminal=false
Categories=Graphics;2DGraphics;RasterGraphics;
MimeType=application/x-kixel;
StartupWMClass=kixel
D
cat > "$HOME/.local/share/mime/packages/kixel.xml" <<M
<?xml version="1.0" encoding="UTF-8"?>
<mime-info xmlns="http://www.freedesktop.org/standards/shared-mime-info">
  <mime-type type="application/x-kixel"><comment>Projeto do Kixel</comment><glob pattern="*.kixel"/><icon name="kixel"/></mime-type>
</mime-info>
M
update-mime-database "$HOME/.local/share/mime" >/dev/null 2>&1 || true
update-desktop-database "$HOME/.local/share/applications" >/dev/null 2>&1 || true
xdg-mime default kixel.desktop application/x-kixel 2>/dev/null || true
gtk-update-icon-cache -q "$HOME/.local/share/icons/hicolor" 2>/dev/null || true
echo "Kixel instalado. Abra pelo menu de apps ou com: kixel   (linha de comando: kixel-cli help)"
