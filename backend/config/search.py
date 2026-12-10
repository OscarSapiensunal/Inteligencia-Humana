"""Búsqueda de texto tolerante: sin mayúsculas, sin tildes y sin importar el orden de las palabras.

Dos piezas que deben decir lo mismo:
- `fold_text` (Python) normaliza la consulta: NFKD, quita marcas diacríticas, minúsculas y espacios.
- `Fold` (transform de Django, `campo__fold__contains=...`) hace lo mismo en la BD con Replace
  encadenado y Lower. Funciona igual en Postgres, SQLite y MySQL, sin extensiones.

Uso: `match_words(qs, "calculo  diferencial", "title", "subject__name")`. Cada palabra debe
aparecer en alguno de los campos indicados.
"""
import unicodedata

from django.db.models import CharField, Q, TextField, Transform, Value
from django.db.models.functions import Lower, Replace

# Letras con tilde del español, ñ y ü, en mayúscula y minúscula. Se reemplazan antes de Lower().
# La lista va corta a propósito: cada reemplazo anida una llamada REPLACE, y SQLite tiene un límite
# de profundidad del parser (con 49 niveles falla con "parser stack overflow").
_ACCENTED = {'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ü': 'u', 'ñ': 'n'}
# Marcas combinadas sueltas, para textos guardados en forma descompuesta (NFD): "a" + acento.
_COMBINING_MARKS = ['\u0301', '\u0303', '\u0308']

_REPLACEMENTS = (
    [(src, dst) for src, dst in _ACCENTED.items()]
    + [(src.upper(), dst) for src, dst in _ACCENTED.items()]
    + [(mark, '') for mark in _COMBINING_MARKS]
)


def fold_text(text: str | None) -> str:
    """Forma buscable de un texto: sin tildes, en minúsculas y con espacios simples."""
    if not text:
        return ''
    decomposed = unicodedata.normalize('NFKD', text)
    plain = ''.join(ch for ch in decomposed if not unicodedata.combining(ch))
    return ' '.join(plain.lower().split())


def query_words(text: str | None) -> list[str]:
    return fold_text(text).split()


def fold_expression(expression):
    """Expresión SQL equivalente a fold_text sobre un campo de la BD."""
    for src, dst in _REPLACEMENTS:
        expression = Replace(expression, Value(src), Value(dst))
    return Lower(expression)


class Fold(Transform):
    """Permite `campo__fold__contains='calculo'` sobre cualquier campo de texto."""

    lookup_name = 'fold'

    def as_sql(self, compiler, connection):
        return compiler.compile(fold_expression(self.lhs))


CharField.register_lookup(Fold)
TextField.register_lookup(Fold)


def match_words(queryset, text: str | None, *fields: str):
    """Filtra por cada palabra de `text` (en cualquier orden) contra cualquiera de `fields`."""
    for word in query_words(text):
        condition = Q()
        for field in fields:
            condition |= Q(**{f'{field}__fold__contains': word})
        queryset = queryset.filter(condition)
    return queryset
