-- Permite que `python manage.py test` cree su base temporal test_inteligencia_humana.
GRANT ALL PRIVILEGES ON `test_inteligencia_humana`.* TO 'ih'@'%';
FLUSH PRIVILEGES;
