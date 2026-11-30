from django.urls import path

from . import views

urlpatterns = [
    path('categories/', views.CategoryList.as_view()),
    path('subjects/', views.SubjectList.as_view()),
]
