from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from . import views

urlpatterns = [
    path('auth/google/', views.GoogleSignIn.as_view()),
    path('auth/email/', views.EmailSignIn.as_view()),
    path('auth/demo/', views.DemoSignIn.as_view()),
    path('auth/token/refresh/', TokenRefreshView.as_view()),
    path('accounts/register/', views.Register.as_view()),
    path('accounts/me/', views.Me.as_view()),
    path('accounts/me/tutor-profile/', views.MyTutorProfile.as_view()),
    path('accounts/<int:pk>/', views.PublicAccount.as_view()),
    path('tutors/', views.TutorSearch.as_view()),
]
