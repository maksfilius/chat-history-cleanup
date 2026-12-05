# Chrome Web Store listing copy — localized

Translations of the "Detailed description" in `listing.md`. `Name` and `Summary` are copied
verbatim from `ext_name` / `ext_description` in `public/_locales/<locale>/messages.json`.
Terminology follows the UI strings in the same files.

## ja

Name: ChatGPT チャット一括削除・アーカイブ — Chat Cleanup

Summary: ChatGPT の履歴を安全に整理：チャットの一括削除・アーカイブ・アーカイブ解除、期間で絞り込み、重要なチャットを保護、実行前に必ず確認。

長くなった ChatGPT の履歴を整理しましょう。古いチャットを見つけて一括でアーカイブ・削除したり、アーカイブ済みのチャットを履歴に戻したりできます。すべてを消去する必要はありません。

Chat Cleanup は chatgpt.com にサイドパネルを追加します。会話を検索・フィルターで絞り込み、対象のタイトルと件数を正確に確認してから実行できます。確認するまで何も変更されません。

履歴

• タイトルを検索。最終更新（30・90・180・365 日、または期間を指定）、プロジェクト、無題のチャットで絞り込み
• チャットを個別に選択、Shift キーを押しながらクリックで範囲選択、表示中のチャットをすべて選択、選択の反転にも対応
• 一括でアーカイブ、または別途表示される警告を確認したうえで完全に削除
• 進行状況とすべての失敗を表示。バッチを途中で停止し、ページを再読み込みした後に再開可能

アーカイブ

• プロジェクト内のものも含め、アーカイブ済みのチャットをすべて表示。同じ検索とフィルターを利用可能
• チャットを一括でアーカイブ解除して、履歴に戻す
• 不要になったアーカイブ済みのチャットを完全に削除

誤操作を防ぐ設計

自動で削除されることはありません。どのバッチも実行前に確認が必要で、対象のタイトルと合計件数が表示されます。完全な削除は元に戻せないため、専用の警告が表示されます。

ピン留めされたチャット、プロジェクト内のチャット、手動で保護したチャット、保護の状態を確認できないチャットは、「すべて選択」と「選択を反転」ではスキップされます。保護されたチャットも手動で選択できますが、その場合は開始前に Chat Cleanup がその旨をお知らせします。

ChatGPT がアーカイブやアーカイブ解除のリクエストを受け付けた後、サイドバーへの反映に数分かかることがあります。Chat Cleanup は同じ操作を繰り返さずに待つよう案内します。

ChatGPT になじむデザイン

パネルは ChatGPT のライト／ダークテーマに合わせて表示され、英語、ドイツ語、日本語、韓国語、ロシア語、繁体字中国語に対応しています。

使い方

1. ChatGPT を開き、「チャット管理」ボタンをクリックします。
2. 「チャット」または「アーカイブ」を選び、検索、フィルター、選択を行います。
3. 対象となるチャットの一覧を正確に確認します。
4. アーカイブ、アーカイブ解除、または削除を実行し、表示される進行状況を確認します。

プライバシーに配慮した設計

Chat Cleanup には、アカウント、バックエンド、アナリティクス、広告、クラウド同期が一切ありません。chatgpt.com 上でのみ動作し、ログイン中の既存のセッションを通じて ChatGPT とのみ通信します。結果を検証するため、選択した会話の詳細レスポンスを ChatGPT から取得する場合があります。メッセージの内容が分析、保存されることも、開発者に送信されることもありません。保護の設定と未完了のバッチの状態は Chrome 内にローカル保存されます。

Chat Cleanup は無料です。Chrome 上の ChatGPT ウェブアプリで動作し、ChatGPT アカウントへのログインが必要です。

Chat Cleanup は独立した拡張機能であり、OpenAI との提携関係はなく、OpenAI による承認を受けたものでもありません。

## ko

Name: ChatGPT 채팅 일괄 삭제 및 보관 — Chat Cleanup

Summary: ChatGPT 기록을 안전하게 관리하세요. 채팅 일괄 삭제, 보관, 보관 해제, 기간별 필터, 중요한 채팅 보호, 모든 작업 전 검토.

길어진 ChatGPT 기록을 관리하세요. 오래된 채팅을 찾아 일괄 보관하거나 삭제하고, 보관된 채팅을 다시 기록으로 되돌릴 수 있습니다. 전부 지울 필요가 없습니다.

Chat Cleanup은 chatgpt.com에 사이드 패널을 추가합니다. 대화를 검색하고 필터링한 뒤, 정확한 제목과 개수를 검토하고 실행하세요. 확인하기 전에는 아무것도 변경되지 않습니다.

내 기록

• 제목 검색, 마지막 활동(30·90·180·365일 또는 기간 지정), 프로젝트, 제목 없는 채팅으로 필터
• 채팅 개별 선택, Shift 클릭으로 범위 선택, 표시된 채팅 모두 선택, 선택 반전
• 일괄 보관, 또는 별도의 경고를 거쳐 영구 삭제
• 진행 상황과 모든 실패를 표시하며, 작업을 중지하고 페이지를 새로 고친 뒤 이어서 진행 가능

보관함

• 프로젝트의 채팅을 포함한 모든 보관된 채팅을 같은 검색과 필터로 확인
• 채팅을 일괄 보관 해제하여 기록으로 되돌리기
• 더 이상 필요 없는 보관된 채팅을 영구 삭제

실수를 막는 설계

자동으로 삭제되는 것은 없습니다. 모든 작업은 확인이 필요하며, 대상 채팅의 제목과 전체 개수를 보여 줍니다. 영구 삭제는 되돌릴 수 없으므로 별도의 경고가 표시됩니다.

고정된 채팅, 프로젝트 안의 채팅, 직접 보호한 채팅, 보호 상태를 확인할 수 없는 채팅은 모두 선택과 선택 반전에서 건너뜁니다. 보호된 채팅도 직접 선택할 수 있으며, 이 경우 Chat Cleanup이 시작 전에 알려 줍니다.

ChatGPT가 보관 또는 보관 해제 요청을 수락한 뒤에도 사이드바가 업데이트되는 데 몇 분 걸릴 수 있습니다. Chat Cleanup은 같은 작업을 반복하지 말고 기다리도록 안내합니다.

ChatGPT에 자연스럽게

패널은 ChatGPT의 라이트 또는 다크 테마를 따르며, 영어, 독일어, 일본어, 한국어, 러시아어, 중국어(번체)를 지원합니다.

사용 방법

1. ChatGPT를 열고 채팅 관리 버튼을 클릭합니다.
2. 채팅 또는 보관함을 선택한 다음 검색, 필터링 또는 선택합니다.
3. 대상 채팅의 정확한 목록을 검토합니다.
4. 보관, 보관 해제 또는 삭제를 실행하고 표시되는 진행 상황을 확인합니다.

개인정보를 우선하는 설계

Chat Cleanup에는 계정, 백엔드, 분석, 광고, 클라우드 동기화가 없습니다. chatgpt.com에서만 실행되며, 이미 로그인된 세션을 통해 ChatGPT와만 통신합니다. 결과를 확인하기 위해 선택한 대화의 상세 응답을 ChatGPT에서 가져올 수 있습니다. 메시지 내용은 분석, 보관되거나 개발자에게 전송되지 않습니다. 보호 설정과 완료되지 않은 작업의 상태는 Chrome에 로컬로 저장됩니다.

Chat Cleanup은 무료입니다. Chrome의 ChatGPT 웹 앱에서 작동하며, ChatGPT 계정에 로그인되어 있어야 합니다.

Chat Cleanup은 독립적인 확장 프로그램이며 OpenAI와 제휴 관계가 없고 OpenAI의 보증을 받지 않았습니다.

## zh_TW

Name: ChatGPT 對話批次刪除與封存 — Chat Cleanup

Summary: 安全管理 ChatGPT 對話紀錄：批次刪除、封存或取消封存對話，依時間篩選，保護重要對話，每次操作前都可確認。

輕鬆管理冗長的 ChatGPT 對話紀錄：找出舊對話、批次封存或刪除，也能將已封存的對話取消封存，不必全部清空。

Chat Cleanup 會在 chatgpt.com 加入側邊面板。搜尋並篩選你的對話，確認確切的標題與數量後再執行。在你確認之前，什麼都不會變更。

你的對話紀錄

• 搜尋標題；依最後活動（30、90、180 或 365 天，或自訂範圍）、專案或未命名對話篩選
• 可逐一選取對話、按住 Shift 點選一個範圍、選取所有顯示的對話，或反向選取
• 批次封存，或在另一道警告後永久刪除
• 查看進度與每一項失敗；可停止批次作業，並在重新載入頁面後繼續

你的封存

• 查看所有已封存的對話（包括專案中的對話），並使用相同的搜尋與篩選
• 批次取消封存，讓對話回到你的對話紀錄
• 永久刪除不再需要的已封存對話

防止誤刪的設計

不會自動刪除任何內容。每個批次作業都需要你確認，並顯示受影響的標題與總數。永久刪除無法復原，因此會另外顯示警告。

已釘選的對話、專案中的對話、手動保護的對話，以及無法驗證保護狀態的對話，都會被「全選」和「反向選取」略過。你仍可手動選取受保護的對話，Chat Cleanup 會在開始前提醒你這項例外。

ChatGPT 接受封存或取消封存要求後，側邊欄可能需要幾分鐘才會更新。Chat Cleanup 會提醒你稍候，而不是重複相同的操作。

融入 ChatGPT

面板會配合 ChatGPT 的淺色或深色主題，並提供英文、德文、日文、韓文、俄文與繁體中文介面。

使用方式

1. 開啟 ChatGPT，點選「管理對話」按鈕。
2. 選擇「對話」或「封存」，然後搜尋、篩選或選取。
3. 確認要處理的對話清單。
4. 封存、取消封存或刪除，並查看顯示的進度。

以隱私為設計核心

Chat Cleanup 沒有帳戶、後端、分析、廣告或雲端同步。它只在 chatgpt.com 上執行，並且只透過你現有的登入工作階段與 ChatGPT 通訊。為了驗證結果，它可能會從 ChatGPT 取得所選對話的詳細回應。訊息內容不會被分析、保留，也不會傳送給開發者。保護設定與未完成批次的狀態會儲存在本機的 Chrome 中。

Chat Cleanup 完全免費。適用於 Chrome 中的 ChatGPT 網頁版，且需要登入 ChatGPT 帳戶。

Chat Cleanup 是獨立的擴充功能，與 OpenAI 沒有關聯，也未獲得 OpenAI 認可。

## de

Name: ChatGPT-Chats in Massen löschen & archivieren — Chat Cleanup

Summary: ChatGPT-Verlauf sicher verwalten: Chats in Massen löschen, archivieren oder aus dem Archiv holen, filtern, schützen, alles prüfen.

Behalte den Überblick über einen langen ChatGPT-Verlauf: Finde alte Chats, archiviere oder lösche sie gesammelt und hol archivierte Chats wieder aus dem Archiv – ohne gleich alles zu löschen.

Chat Cleanup ergänzt chatgpt.com um ein Seitenpanel. Durchsuche und filtere deine Unterhaltungen, prüfe die genauen Titel und die Anzahl – und handle erst dann. Nichts ändert sich, bevor du bestätigst.

DEIN VERLAUF

• Titel durchsuchen; nach letzter Aktivität (30, 90, 180 oder 365 Tage oder eigener Zeitraum), Projekt oder Chats ohne Titel filtern
• Einzelne Chats auswählen, einen Bereich per Umschalt-Klick, alle angezeigten – oder die Auswahl umkehren
• Gesammelt archivieren oder nach einer gesonderten Warnung endgültig löschen
• Fortschritt und jeden Fehler sehen; einen Vorgang stoppen und nach dem Neuladen der Seite fortsetzen

DEIN ARCHIV

• Alle archivierten Chats sehen, auch die aus Projekten – mit derselben Suche und denselben Filtern
• Chats gesammelt aus dem Archiv holen, damit sie wieder in deinem Verlauf erscheinen
• Archivierte Chats, die du nicht mehr brauchst, endgültig löschen

SCHUTZ VOR VERSEHEN

Nichts wird automatisch gelöscht. Jeder Vorgang muss bestätigt werden und zeigt die betroffenen Titel und die Gesamtzahl. Endgültiges Löschen hat eine eigene Warnung, weil es sich nicht rückgängig machen lässt.

Angeheftete Chats, Chats in Projekten, von dir geschützte Chats und Chats, deren Schutzstatus sich nicht prüfen lässt, werden von „Alle auswählen“ und „Auswahl umkehren“ übersprungen. Einen geschützten Chat kannst du trotzdem von Hand auswählen; Chat Cleanup weist dich vor dem Start darauf hin.

Nachdem ChatGPT Anfragen zum Archivieren oder Aus-dem-Archiv-Holen angenommen hat, kann die Seitenleiste einige Minuten zum Aktualisieren brauchen. Chat Cleanup sagt dir dann, dass du warten sollst, statt dieselbe Aktion zu wiederholen.

FÜGT SICH NAHTLOS EIN

Das Panel folgt dem hellen oder dunklen Design von ChatGPT und ist auf Deutsch, Englisch, Japanisch, Koreanisch, Russisch und traditionellem Chinesisch verfügbar.

SO FUNKTIONIERT'S

1. Öffne ChatGPT und klicke auf „Chats verwalten“.
2. Wähle „Chats“ oder „Archiv“, dann suche, filtere oder wähle aus.
3. Prüfe die genaue Liste der Chats.
4. Archiviere, hol aus dem Archiv oder lösche – und verfolge den angezeigten Fortschritt.

PRIVATSPHÄRE VON ANFANG AN

Chat Cleanup hat kein Konto, kein Backend, keine Analyse, keine Werbung und keine Cloud-Synchronisierung. Es läuft nur auf chatgpt.com und kommuniziert ausschließlich mit ChatGPT – über deine bestehende angemeldete Sitzung. Um ein Ergebnis zu überprüfen, kann es die Detailantwort einer ausgewählten Unterhaltung von ChatGPT abrufen. Nachrichteninhalte werden weder analysiert noch gespeichert oder an den Entwickler gesendet. Schutzeinstellungen und der Stand unvollständiger Vorgänge werden lokal in Chrome gespeichert.

Chat Cleanup ist kostenlos. Es funktioniert mit der ChatGPT-Web-App in Chrome und setzt ein angemeldetes ChatGPT-Konto voraus.

Chat Cleanup ist eine unabhängige Erweiterung und steht in keiner Verbindung zu OpenAI; sie wird von OpenAI weder unterstützt noch empfohlen.

## ru

Name: Удалить и архивировать чаты ChatGPT массово — Chat Cleanup

Summary: Безопасная очистка истории ChatGPT: массово удаляйте, архивируйте и разархивируйте чаты, фильтруйте по дате, защищайте важные.

Наведите порядок в длинной истории ChatGPT: находите старые чаты, массово архивируйте или удаляйте их и возвращайте архивированные чаты обратно — без полной очистки истории.

Chat Cleanup добавляет на chatgpt.com боковую панель. Ищите и фильтруйте чаты, проверьте точные названия и количество — и только потом действуйте. Ничего не изменится, пока вы не подтвердите.

ВАША ИСТОРИЯ

• Поиск по названиям; фильтры по активности (30, 90, 180 или 365 дней либо свой период), проекту или чатам без названия
• Выбор отдельных чатов, диапазона через Shift-клик, всех показанных — или инвертирование выбора
• Массовая архивация или безвозвратное удаление после отдельного предупреждения
• Прогресс и каждая ошибка на виду; пакет можно остановить и продолжить после перезагрузки страницы

ВАШ АРХИВ

• Все архивированные чаты, включая чаты из проектов, с теми же поиском и фильтрами
• Массовая разархивация, чтобы вернуть чаты в историю
• Безвозвратное удаление архивированных чатов, которые больше не нужны

ЗАЩИТА ОТ СЛУЧАЙНЫХ ДЕЙСТВИЙ

Ничего не удаляется автоматически. Каждый пакет требует подтверждения и показывает названия затронутых чатов и их общее количество. Для безвозвратного удаления есть отдельное предупреждение, потому что его нельзя отменить.

Закреплённые чаты, чаты в проектах, защищённые вручную чаты и чаты, статус защиты которых не удаётся проверить, пропускаются при «Выбрать все» и «Инвертировать выбор». Защищённый чат по-прежнему можно отметить вручную — перед запуском Chat Cleanup обратит на это внимание.

После того как ChatGPT примет запросы на архивацию или разархивацию, его боковая панель может обновиться только через несколько минут. Chat Cleanup подскажет подождать, а не повторять то же действие.

ОРГАНИЧНО ВПИСЫВАЕТСЯ

Панель следует светлой или тёмной теме ChatGPT и доступна на английском, немецком, японском, корейском, русском и традиционном китайском языках.

КАК ЭТО РАБОТАЕТ

1. Откройте ChatGPT и нажмите кнопку «Управление чатами».
2. Выберите «Чаты» или «Архив», затем воспользуйтесь поиском, фильтрами или выберите чаты.
3. Проверьте точный список чатов.
4. Архивируйте, разархивируйте или удалите их и следите за прогрессом.

КОНФИДЕНЦИАЛЬНОСТЬ ПО УМОЛЧАНИЮ

У Chat Cleanup нет аккаунта, бэкенда, аналитики, рекламы и облачной синхронизации. Расширение работает только на chatgpt.com и обменивается данными только с ChatGPT через ваш текущий сеанс, в котором вы уже вошли. Чтобы проверить результат, оно может загрузить из ChatGPT подробные данные выбранного чата. Текст сообщений не анализируется, не сохраняется и не отправляется разработчику. Настройки защиты и состояние незавершённых пакетов хранятся локально в Chrome.

Chat Cleanup бесплатен. Он работает с веб-версией ChatGPT в Chrome и требует входа в аккаунт ChatGPT.

Chat Cleanup — независимое расширение. Оно не связано с OpenAI и не одобрено OpenAI.
