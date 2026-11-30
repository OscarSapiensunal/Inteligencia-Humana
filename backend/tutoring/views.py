from django.db.models import Count, Q
from django.http import Http404
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.views import get_tutor

from . import services
from .models import Post, PostResponse, TutoringSession
from .serializers import (
    DirectRequestInputSerializer, MyResponseSerializer, PostInputSerializer,
    PostResponseViewSerializer, PostViewSerializer, SessionViewSerializer,
)

ACTIVE = Q(responses__status__in=[PostResponse.Status.PENDING, PostResponse.Status.ACCEPTED,
                                  PostResponse.Status.REJECTED])


def post_queryset():
    return (Post.objects
            .select_related('author__tutor_profile', 'subject__category')
            .annotate(response_count=Count('responses', filter=ACTIVE, distinct=True),
                      accepted_count=Count('responses', filter=Q(responses__status=PostResponse.Status.ACCEPTED),
                                           distinct=True)))


def posts_by_id(ids):
    return {p.pk: p for p in post_queryset().filter(pk__in=set(ids))}


def visible_post(request, pk) -> Post:
    """Las solicitudes directas solo las ven quien pide y el tutor elegido."""
    post = get_object_or_404(post_queryset(), pk=pk)
    if post.target_tutor_id and request.user.pk not in (post.author_id, post.target_tutor_id):
        raise Http404
    return post


class PostList(APIView):
    """GET /posts/ (cartelera, HU-06) y POST /posts/ (publicar)."""

    def get(self, request):
        services.expire_old_posts()
        p = request.query_params
        qs = post_queryset()
        if p.get('author_id'):
            qs = qs.filter(author_id=p['author_id']).exclude(status=Post.Status.CANCELLED)
            if str(request.user.pk) != p['author_id']:
                qs = qs.filter(target_tutor__isnull=True)
        else:
            qs = qs.filter(status=Post.Status.OPEN, target_tutor__isnull=True)
        for field in ('type', 'modality', 'subject_id'):
            if p.get(field):
                qs = qs.filter(**{field: p[field]})
        if p.get('category_id'):
            qs = qs.filter(subject__category_id=p['category_id'])
        for word in p.get('text', '').split():
            qs = qs.filter(Q(title__icontains=word) | Q(description__icontains=word)
                           | Q(subject__name__icontains=word) | Q(author__full_name__icontains=word))
        return Response(PostViewSerializer(qs.order_by('starts_at'), many=True).data)

    def post(self, request):
        s = PostInputSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        post = services.create_post(request.user, dict(s.validated_data))
        return Response(PostViewSerializer(post_queryset().get(pk=post.pk)).data, status=status.HTTP_201_CREATED)


class PostDetail(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, pk):
        services.expire_old_posts()
        return Response(PostViewSerializer(visible_post(request, pk)).data)


class PostCancel(APIView):
    def post(self, request, pk):
        services.cancel_post(request.user, pk)
        return Response(status=status.HTTP_204_NO_CONTENT)


class PostResponses(APIView):
    """GET: el autor ve todas; quien se postuló ve la suya. POST: postularse o tomar cupo."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        post = get_object_or_404(Post, pk=pk)
        qs = post.responses.exclude(status=PostResponse.Status.WITHDRAWN).select_related('responder__tutor_profile')
        if post.author_id != request.user.pk:
            qs = qs.filter(responder=request.user)
        return Response(PostResponseViewSerializer(qs, many=True).data)

    def post(self, request, pk):
        services.respond(request.user, pk, request.data.get('message', ''))
        return Response(status=status.HTTP_201_CREATED)


class ResponseWithdraw(APIView):
    def post(self, request, pk):
        services.withdraw(request.user, pk)
        return Response(status=status.HTTP_204_NO_CONTENT)


class ResponseAccept(APIView):
    def post(self, request, pk):
        services.accept(request.user, pk)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MyResponses(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        qs = (PostResponse.objects.filter(responder=request.user, post__target_tutor__isnull=True)
              .exclude(status=PostResponse.Status.WITHDRAWN).select_related('responder__tutor_profile'))
        context = {'posts': posts_by_id(r.post_id for r in qs)}
        return Response(MyResponseSerializer(qs, many=True, context=context).data)


class DirectRequestCreate(APIView):
    """POST /tutors/<id>/requests/ — solicitar a un tutor concreto (HU-08)."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        tutor = get_tutor(pk)
        s = DirectRequestInputSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        post = services.create_direct_request(request.user, tutor, dict(s.validated_data))
        return Response(PostViewSerializer(post_queryset().get(pk=post.pk)).data, status=status.HTTP_201_CREATED)


class IncomingRequests(APIView):
    """GET /requests/incoming/ — solicitudes directas pendientes para mí (HU-09)."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        services.expire_old_posts()
        qs = post_queryset().filter(target_tutor=request.user, status=Post.Status.OPEN).order_by('starts_at')
        return Response(PostViewSerializer(qs, many=True).data)


class DirectRequestAnswer(APIView):
    """POST /posts/<id>/answer/ {accept: true|false} (HU-10)."""

    def post(self, request, pk):
        services.answer_direct_request(request.user, pk, bool(request.data.get('accept')))
        return Response(status=status.HTTP_204_NO_CONTENT)


class MySessions(APIView):
    """GET /sessions/mine/ — agenda e historial (HU-11, HU-12)."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        qs = (TutoringSession.objects.filter(participants__account=request.user)
              .prefetch_related('participants__account__tutor_profile').distinct())
        posts = posts_by_id(s.post_id for s in qs)
        sessions = sorted(qs, key=lambda s: posts[s.post_id].starts_at)
        return Response(SessionViewSerializer(sessions, many=True, context={'request': request, 'posts': posts}).data)


class SessionCancel(APIView):
    def post(self, request, pk):
        services.cancel_session(request.user, pk)
        return Response(status=status.HTTP_204_NO_CONTENT)
