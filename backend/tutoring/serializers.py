from rest_framework import serializers

from accounts.serializers import PublicAccountSerializer, TutorReputationSerializer
from catalog.models import Subject
from catalog.serializers import CategorySerializer, SubjectSerializer

from .models import Post, PostResponse, SessionParticipant, TutoringSession


class PostInputSerializer(serializers.ModelSerializer):
    """Lo que llega al publicar (BR-03: todos estos campos son obligatorios)."""
    subject_id = serializers.PrimaryKeyRelatedField(source='subject', queryset=Subject.objects.all())

    class Meta:
        model = Post
        fields = ['type', 'subject_id', 'title', 'description', 'modality', 'place',
                  'price', 'capacity', 'starts_at', 'ends_at']
        extra_kwargs = {'place': {'required': False, 'allow_blank': True},
                        'description': {'required': False, 'allow_blank': True}}


class DirectRequestInputSerializer(PostInputSerializer):
    class Meta(PostInputSerializer.Meta):
        fields = [f for f in PostInputSerializer.Meta.fields if f not in ('type', 'capacity')]


class PostViewSerializer(serializers.ModelSerializer):
    """Publicación lista para pintar: incluye autor, materia, área y conteos."""
    id = serializers.CharField(read_only=True)
    author_id = serializers.CharField()
    subject_id = serializers.CharField()
    target_tutor_id = serializers.CharField(allow_null=True)
    author = PublicAccountSerializer()
    subject = SubjectSerializer()
    category = CategorySerializer(source='subject.category')
    response_count = serializers.IntegerField()
    accepted_count = serializers.IntegerField()

    class Meta:
        model = Post
        fields = ['id', 'author_id', 'type', 'subject_id', 'title', 'description', 'modality', 'place',
                  'price', 'capacity', 'starts_at', 'ends_at', 'status', 'published_at', 'target_tutor_id',
                  'author', 'subject', 'category', 'response_count', 'accepted_count']


class PostResponseViewSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    post_id = serializers.CharField()
    responder_id = serializers.CharField()
    responder = TutorReputationSerializer()

    class Meta:
        model = PostResponse
        fields = ['id', 'post_id', 'responder_id', 'message', 'status', 'created_at', 'responded_at', 'responder']


class MyResponseSerializer(PostResponseViewSerializer):
    post = serializers.SerializerMethodField()

    class Meta(PostResponseViewSerializer.Meta):
        fields = PostResponseViewSerializer.Meta.fields + ['post']

    def get_post(self, obj):
        return PostViewSerializer(self.context['posts'][obj.post_id]).data


class ParticipantSerializer(serializers.ModelSerializer):
    account_id = serializers.CharField()

    class Meta:
        model = SessionParticipant
        fields = ['account_id', 'role']


class SessionViewSerializer(serializers.ModelSerializer):
    """Una tutoría vista por uno de sus participantes."""
    id = serializers.CharField(read_only=True)
    post_id = serializers.CharField()
    participants = ParticipantSerializer(many=True)
    post = serializers.SerializerMethodField()
    counterparts = serializers.SerializerMethodField()
    my_role = serializers.SerializerMethodField()

    class Meta:
        model = TutoringSession
        fields = ['id', 'post_id', 'participants', 'place_or_link', 'status', 'created_at',
                  'post', 'counterparts', 'my_role']

    def _me(self, obj):
        return next(p for p in obj.participants.all() if p.account_id == self.context['request'].user.pk)

    def get_my_role(self, obj):
        return self._me(obj).role

    def get_post(self, obj):
        return PostViewSerializer(self.context['posts'][obj.post_id]).data

    def get_counterparts(self, obj):
        """Con quién es la tutoría. El correo y el teléfono solo se comparten entre participantes (Ley 1581)."""
        me = self._me(obj)
        others = [p for p in obj.participants.all() if p.account_id != me.account_id
                  and (me.role == SessionParticipant.Role.TUTOR or p.role == SessionParticipant.Role.TUTOR)]
        scheduled = obj.status == TutoringSession.Status.SCHEDULED
        # El teléfono solo aparece en tutorías programadas (confirmadas), nunca en las realizadas o canceladas.
        return [{**PublicAccountSerializer(p.account).data, 'institutional_email': p.account.email,
                 **({'phone': p.account.phone} if scheduled else {})} for p in others]


class SyntheticDataSerializer(serializers.Serializer):
    """Estado de los datos demo. `enabled` es el único campo que se escribe (PATCH)."""
    enabled = serializers.BooleanField()
    demo_accounts = serializers.IntegerField(read_only=True)
    demo_posts = serializers.IntegerField(read_only=True)
