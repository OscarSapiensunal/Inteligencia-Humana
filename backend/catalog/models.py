from django.db import models


class Category(models.Model):
    """Área: Académico, Artístico, Deportivo."""
    name = models.CharField(max_length=60, unique=True)

    class Meta:
        verbose_name = 'categoría'
        ordering = ['id']

    def __str__(self):
        return self.name


class Subject(models.Model):
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name='subjects')
    name = models.CharField(max_length=80, unique=True)

    class Meta:
        verbose_name = 'materia'
        ordering = ['category_id', 'name']

    def __str__(self):
        return self.name
