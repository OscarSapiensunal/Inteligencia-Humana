from django.db import migrations, models

ADMIN_EMAIL = 'clagosm@unal.edu.co'


def promote_admin(apps, schema_editor):
    Account = apps.get_model('accounts', 'Account')
    Account.objects.filter(email=ADMIN_EMAIL).update(is_admin=True)


class Migration(migrations.Migration):

    dependencies = [
        ('accounts', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='account',
            name='is_admin',
            field=models.BooleanField(default=False, help_text='Puede activar datos sintéticos y otras tareas de administración.'),
        ),
        # Al revertir no se quita la marca: quitarla podría dejar sin acceso a quien ya administra.
        migrations.RunPython(promote_admin, migrations.RunPython.noop),
    ]
