from rest_framework import serializers

from .models import Category, Subject


class CategorySerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    class Meta:
        model = Category
        fields = ['id', 'name']


class SubjectSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    category_id = serializers.CharField(read_only=True)

    class Meta:
        model = Subject
        fields = ['id', 'category_id', 'name']
