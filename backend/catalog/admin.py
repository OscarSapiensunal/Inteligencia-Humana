from django.contrib import admin

from .models import Category, Subject

admin.site.register(Category)


@admin.register(Subject)
class SubjectAdmin(admin.ModelAdmin):
    list_display = ['name', 'category']
    list_filter = ['category']
