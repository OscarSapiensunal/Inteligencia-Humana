from django.contrib import admin

from .models import Post, PostResponse, SessionParticipant, TutoringSession


class ResponseInline(admin.TabularInline):
    model = PostResponse
    extra = 0


@admin.register(Post)
class PostAdmin(admin.ModelAdmin):
    list_display = ['title', 'type', 'author', 'subject', 'starts_at', 'status']
    list_filter = ['type', 'status', 'modality']
    search_fields = ['title', 'author__full_name']
    inlines = [ResponseInline]


class ParticipantInline(admin.TabularInline):
    model = SessionParticipant
    extra = 0


@admin.register(TutoringSession)
class SessionAdmin(admin.ModelAdmin):
    list_display = ['post', 'status', 'created_at']
    list_filter = ['status']
    inlines = [ParticipantInline]
