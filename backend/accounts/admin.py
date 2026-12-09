from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import Account, AvailabilitySlot, TutorProfile


@admin.register(Account)
class AccountAdmin(UserAdmin):
    list_display = ['email', 'full_name', 'faculty', 'active_role', 'is_active', 'is_admin']
    search_fields = ['email', 'full_name']
    fieldsets = UserAdmin.fieldsets + (
        ('Plataforma', {'fields': ['full_name', 'faculty', 'active_role', 'interest_categories', 'data_consent_at', 'is_admin']}),
    )


class SlotInline(admin.TabularInline):
    model = AvailabilitySlot
    extra = 0


@admin.register(TutorProfile)
class TutorProfileAdmin(admin.ModelAdmin):
    list_display = ['account', 'active']
    inlines = [SlotInline]
