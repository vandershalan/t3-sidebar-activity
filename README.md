# T3 Sidebar Activity

Lokalna modyfikacja listy wątków w T3 Code (Beta) na macOS. Korzysta z opcji **Custom Frontend**. Skrypt tworzy kopię interfejsu z zainstalowanej aplikacji i zachowuje oryginalny pakiet aplikacji. Repozytorium zawiera wyłącznie kod modyfikacji, instalator i testy.

## Obsługa

Ikona suwaków obok **Projects** otwiera ustawienia.

- Wybierz, czy wątek przesuwa się na górę po wysłaniu wiadomości, po pomyślnym zakończeniu pracy modelu czy po obu zdarzeniach. Wyłącz oba przełączniki, aby wrócić do kolejności T3.
- Włącz grupowanie po projektach. Możesz też sortować projekty według ostatniej wybranej aktywności w ich wątkach.
- Przypięte wątki mają oddzielny panel na górze lub na dole. Przeciągnij separator, aby zmienić wysokość. Dwuklik przywraca 22%. Obie listy przewijają się niezależnie.

Ustawienia oraz identyfikatory i czasy ostatnich zakończonych odpowiedzi są przechowywane lokalnie w przeglądarce aplikacji.

## Instalacja

Sprawdzono na T3 Code (Beta) 0.1.18. Wymagane są macOS, aplikacja w `/Applications/T3 Code (Beta).app`, Python 3 z Command Line Tools oraz Node.js dostępny w ścieżce LaunchAgenta (np. przez Homebrew). Uruchom T3 przynajmniej raz.

```sh
/usr/bin/python3 setup.py
echo "$HOME/.t3/sidebar-activity/0.1.18/client"
```

W **View → Use Custom Frontend…** wybierz katalog wypisany przez drugą komendę. Katalog zachowuje nazwę 0.1.18 również po aktualizacji. Używaj zaufanej kopii kodu, ponieważ interfejs ma dostęp do środowisk T3.

## Aktualizacje i powrót

LaunchAgent obserwuje pliki aplikacji i dodatkowo sprawdza je co 5 minut. Działa tylko dla wybranego interfejsu. Po wykryciu zmiany przygotowuje nową kopię i sprawdza strukturę oraz składnię JavaScript. Gdy nie rozpozna struktury, pozostawia poprzedni interfejs. Inne wersje T3 mogą wymagać dostosowania skryptu. Log znajduje się w `~/.t3/sidebar-activity/updates.log`.

Aby zainstalować zmiany z repozytorium, po pobraniu kodu ponownie uruchom `setup.py`. Agent nie pobiera kodu z GitHuba.

Aby przywrócić oryginalny interfejs, wybierz **Restore Bundled Frontend** w menu **View**. Aby usunąć automatyczne sprawdzanie, wykonaj też poniższe polecenia.

```sh
launchctl bootout "gui/$(id -u)/local.t3.sidebar-activity"
rm "$HOME/Library/LaunchAgents/local.t3.sidebar-activity.plist"
```

## Testy

Test instalacji i symulacji aktualizacji korzysta z lokalnej aplikacji i katalogu tymczasowego. Test interfejsu wymaga Google Chrome i zainstalowanej kopii interfejsu 0.1.18. Używa przykładowych wątków.

```sh
npm ci
npm test
```
