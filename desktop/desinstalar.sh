#!/bin/sh
# Tira o app de computador do Kixel. Os desenhos salvos ficam em ~/.config/Kixel; use --tudo para apagar também.
rm -rf "$HOME/.local/share/kixel-desktop" "$HOME/.local/bin/kixel" "$HOME/.local/bin/kixel-cli" "$HOME/.local/share/applications/kixel.desktop" \
  "$HOME/.local/share/mime/packages/kixel.xml" "$HOME/.local/share/icons/hicolor/512x512/apps/kixel.png" "$HOME/.local/share/icons/hicolor/scalable/apps/kixel.svg"
[ "$1" = "--tudo" ] && rm -rf "$HOME/.config/Kixel"
update-mime-database "$HOME/.local/share/mime" >/dev/null 2>&1 || true
update-desktop-database "$HOME/.local/share/applications" >/dev/null 2>&1 || true
echo "Kixel removido."
