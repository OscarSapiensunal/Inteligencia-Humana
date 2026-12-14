"""Prepare EAS local Android credentials using the existing signing key."""

import getpass
import json
import os
from pathlib import Path
import sys
import warnings


def main():
    project_dir = Path(__file__).resolve().parents[1]
    keystore_path = ".signing/inteligencia-humana.keystore"
    credentials_path = project_dir / "credentials.json"

    if not (project_dir / keystore_path).is_file():
        raise SystemExit("Coloca el keystore original en " + keystore_path)
    if credentials_path.exists():
        raise SystemExit("Ya existe credentials.json. Revísalo antes de repetir este paso.")
    if not sys.stdin.isatty():
        raise SystemExit("Ejecuta el comando en una terminal interactiva.")

    with warnings.catch_warnings():
        warnings.simplefilter("error", getpass.GetPassWarning)
        try:
            keystore_password = getpass.getpass("Contraseña del keystore: ")
            key_password = getpass.getpass("Contraseña de la clave inteligencia-humana: ")
        except getpass.GetPassWarning:
            raise SystemExit("La terminal no pudo ocultar la entrada. No se guardaron credenciales.")
    if not keystore_password or not key_password:
        raise SystemExit("Introduce ambas contraseñas para guardar la configuración.")

    credentials = {
        "android": {
            "keystore": {
                "keystorePath": keystore_path,
                "keystorePassword": keystore_password,
                "keyAlias": "inteligencia-humana",
                "keyPassword": key_password,
            }
        }
    }

    try:
        with open(
            credentials_path, "x", encoding="utf-8",
            opener=lambda name, flags: os.open(name, flags, 0o600),
        ) as output:
            json.dump(credentials, output, indent=2)
            output.write("\n")
    except FileExistsError:
        raise SystemExit("Ya existe credentials.json. El archivo se conservó.")
    print("Credenciales locales guardadas en credentials.json con permisos privados.")


if __name__ == "__main__":
    try:
        main()
    except (KeyboardInterrupt, EOFError):
        raise SystemExit("\nConfiguración cancelada.")
