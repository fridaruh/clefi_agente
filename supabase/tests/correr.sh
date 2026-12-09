#!/usr/bin/env bash
# Corre todas las pruebas del panel en una base local limpia.
#
# Uso:
#   supabase/tests/correr.sh                  # crea la base "qa_panel", aplica todo y corre las pruebas
#   PGHOST=/tmp PGPORT=5433 PGUSER=postgres supabase/tests/correr.sh
#   MIGRACIONES_DIR=/ruta/otra supabase/tests/correr.sh   # probar con otra copia de las migraciones
#
# Para una rama de Supabase (sin crear base ni mock) ver README.md, sección "En una rama de Supabase".
#
# Sale con código 0 si todo pasa y distinto de 0 si algo falla.
set -u

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$AQUI/.." && pwd)"
MIGRACIONES_DIR="${MIGRACIONES_DIR:-$RAIZ/migrations}"
BASE="${BASE_QA:-qa_panel}"

export PGHOST="${PGHOST:-/tmp}"
export PGPORT="${PGPORT:-5433}"
export PGUSER="${PGUSER:-postgres}"

psql_base() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }

echo "== 1/5 Creando base limpia '$BASE'"
psql_base -d postgres -c "drop database if exists $BASE with (force)" -c "create database $BASE" || exit 2

echo "== 2/5 Imitando Supabase (roles anon, authenticated, service_role y auth.users)"
psql_base -d "$BASE" -f "$AQUI/mock_supabase.sql" || exit 2

echo "== 3/5 Aplicando migraciones de $MIGRACIONES_DIR"
for f in $(ls "$MIGRACIONES_DIR"/*.sql | sort); do
  echo "   $(basename "$f")"
  psql_base -d "$BASE" -f "$f" >/dev/null || { echo "FALLO al aplicar $f"; exit 2; }
done


echo "== 4/5 Cargando datos de prueba"
psql_base -d "$BASE" -f "$RAIZ/datos-prueba/panel_datos_prueba.sql" || exit 2
echo "   (segunda carga, para comprobar que es idempotente)"
psql_base -d "$BASE" -f "$RAIZ/datos-prueba/panel_datos_prueba.sql" || exit 2

echo "== 5/5 Corriendo pruebas"
fallo=0
for t in panel_seguridad.sql panel_vistas.sql; do
  echo "--- $t"
  psql -X -q -v ON_ERROR_STOP=1 -d "$BASE" -f "$AQUI/$t" 2>&1 | grep -v '^$' | sed 's/^psql:[^ ]* //'
  [ "${PIPESTATUS[0]}" -eq 0 ] || fallo=1
done

echo
if [ "$fallo" -eq 0 ]; then echo "RESULTADO: TODAS LAS PRUEBAS PASAN"; else echo "RESULTADO: HAY PRUEBAS QUE FALLAN"; fi
exit "$fallo"
