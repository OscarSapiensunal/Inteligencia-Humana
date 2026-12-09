from django.urls import path

from . import admin_views, views

urlpatterns = [
    path('posts/', views.PostList.as_view()),
    path('posts/<int:pk>/', views.PostDetail.as_view()),
    path('posts/<int:pk>/cancel/', views.PostCancel.as_view()),
    path('posts/<int:pk>/responses/', views.PostResponses.as_view()),
    path('posts/<int:pk>/answer/', views.DirectRequestAnswer.as_view()),
    path('responses/mine/', views.MyResponses.as_view()),
    path('responses/<int:pk>/withdraw/', views.ResponseWithdraw.as_view()),
    path('responses/<int:pk>/accept/', views.ResponseAccept.as_view()),
    path('tutors/<int:pk>/requests/', views.DirectRequestCreate.as_view()),
    path('requests/incoming/', views.IncomingRequests.as_view()),
    path('sessions/mine/', views.MySessions.as_view()),
    path('sessions/<int:pk>/cancel/', views.SessionCancel.as_view()),
    path('admin/synthetic-data/', admin_views.SyntheticData.as_view()),
]
