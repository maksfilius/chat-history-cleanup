# Localization review — 0.3.0 final pass (2026-12-07)

Scope: `public/_locales/*/messages.json` (extension UI) and `marketing/copy/*.json` (Store listing, screenshots, website), all six languages.

**Who reviewed:** AI-assisted review (one reviewer pass per language against a shared brief on meaning, safety and marketing rules), checked and integrated by the developer workflow. **No native-speaker review has taken place.** A native skim of de, ja, ko, ru and zh-TW remains a release task.

- **Semantic** = the text was wrong, misleading, or inconsistent with the product or the safety rules (permanent deletion, unarchive vs. recovery, discard of a recovery record, account wording, rate limits, storage disclosure).
- **Stylistic** = optional naturalness/readability improvement; meaning unchanged.

Long Store descriptions are summarised in the reason column; the full text is in `docs/store/listing-localized.md`.

## Summary

| Language | Semantic | Stylistic |
|---|---|---|
| English | 16 | 0 |
| German | 5 | 14 |
| Russian | 64 | 11 |
| Japanese | 19 | 2 |
| Korean | 25 | 3 |
| Traditional Chinese (Taiwan) | 5 | 6 |

Also changed by hand (English pages outside the generator): `pages/features/archive-manager/` (og:description "restore or remove" → "unarchive or delete"), two blog posts ("no account" → "no extra/separate account"; "resume or discard" now says discarding the saved record deletes no chats and undoes nothing).

## Open points (not changed; need a check against the live ChatGPT UI in that language)

- zh-TW: ChatGPT menu path labels quoted in the archive notice and FAQ (已封存的聊天 / 刪除所有聊天); "workspace" = 工作區 vs. 工作空間.
- ko: menu path "설정 → 데이터 제어 → 아카이브된 채팅" may differ from ChatGPT's Korean label.
- de: "gesammelt löschen" kept for bulk delete (incl. Store name); "mehrere Chats auf einmal löschen" reads a little more naturally but touches many strings. Technical recovery messages still say "Wiederherstellungseintrag" (context is the saved operation, not chats).
- ru: abbreviation "{n} г" for years kept for consistency with "дн"/"мес".
- en: `archive_body` still says archived chats "can be restored from ChatGPT settings" — exact text asserted by the landing test; the Archive tab also unarchives.

## English (`en`)

### Semantic corrections (16)

| File | Key | Previous | Revised | Reason |
|---|---|---|---|---|
| copy/en.json | `store.summary` | Free bulk delete and archive for ChatGPT. Search, filter, restore and manage chats. No extra account or paid limits. | Free bulk delete and archive for ChatGPT. Search, filter, unarchive and manage chats. No extra account or paid limits. | Standalone 'restore' can suggest recovering deleted chats; use 'unarchive' |
| _locales/en/messages.json | `ext_description` | Free bulk delete and archive for ChatGPT. Search, filter, restore and manage chats. No extra account or paid limits. | Free bulk delete and archive for ChatGPT. Search, filter, unarchive and manage chats. No extra account or paid limits. | Generated from store.summary |
| _locales/en/messages.json | `discard_batch` | Discard saved batch | Discard recovery record | 'Discard saved batch' could read as discarding/undoing the chats; the button only forgets the local recovery record |
| _locales/en/messages.json | `batch_rejected` | Cleanup still works; discard the record to hide this. | Cleanup still works. Discarding the record hides this notice; it deletes no chats and undoes nothing. | Make clear discarding only forgets the local record |
| _locales/en/messages.json | `batch_kept` | The unfinished batch was kept. Reopen the panel to resume it, or discard only its saved recovery record. | The unfinished batch was kept. Reopen the panel to resume it, or discard its recovery record. Discarding deletes no chats and does not undo what already finished. | Make clear discarding deletes no chats and undoes nothing |
| _locales/en/messages.json | `halt_rate_limit` | Nothing was lost — wait a few minutes | Your progress is saved — wait a few minutes | 'Nothing was lost' is an absolute claim and confusing in a delete batch; the point is that progress is saved |
| copy/en.json | `screens.overview.text` | Search, filter, archive, restore and delete conversations. | Search, filter, archive, unarchive and delete conversations. | Standalone 'restore' can suggest recovering deleted chats; use 'unarchive' |
| copy/en.json | `screens.bulk.text` | Find, manage and restore your conversations. | Find, manage and unarchive your conversations. | Standalone 'restore' can suggest recovering deleted chats; use 'unarchive' |
| copy/en.json | `screens.archive.text` | Find, restore or remove archived conversations in bulk. | Find, unarchive or delete archived conversations in bulk. | 'remove' was ambiguous (remove from archive vs delete); match UI terms Unarchive/Delete |
| copy/en.json | `site.meta.ogDescription` | Search, filter, bulk delete, archive and restore your ChatGPT conversations | Search, filter, bulk delete, archive and unarchive your ChatGPT conversations | Standalone 'restore' can suggest recovering deleted chats; use 'unarchive' |
| copy/en.json | `site.hero.lede` | Search, filter, bulk delete, archive and restore your conversations | Search, filter, bulk delete, archive and unarchive your conversations | Standalone 'restore' can suggest recovering deleted chats; use 'unarchive' |
| copy/en.json | `site.features.title` | Bulk delete, archive and restore ChatGPT chats | Bulk delete, archive and unarchive ChatGPT chats | Standalone 'restore' can suggest recovering deleted chats; use 'unarchive' |
| copy/en.json | `site.how.steps[2].text` | Archive, restore or delete. | Archive, unarchive or delete. | Standalone 'restore' can suggest recovering deleted chats; use 'unarchive' |
| copy/en.json | `site.privacy.safetyPoints[2]` | Interrupted batches are saved in your browser, so you can resume or discard them. | Interrupted batches are saved in your browser, so you can resume them. Discarding the saved record deletes no chats and undoes nothing. | 'discard them' could suggest discarding undoes or deletes chats |
| copy/en.json | `store.description` | Chat Cleanup has no account, no developer-operated backend | Chat Cleanup needs no account of its own, has no developer-operated backend | 'has no account' could suggest no ChatGPT account is needed |
| copy/en.json | `store.description` | stop a batch at any time | stop a batch at any time (chats already deleted stay deleted) | State that stopping does not undo completed deletions |

### Stylistic improvements (0)

None.

## German (`de`)

### Semantic corrections (5)

| File | Key | Previous | Revised | Reason |
|---|---|---|---|---|
| _locales/de/messages.json | `archive_body` | Archivierte Chats bleiben in deinem Konto und können in den ChatGPT-Einstellungen wiederhergestellt werden. | Archivierte Chats bleiben in deinem Konto und lassen sich über die ChatGPT-Einstellungen wieder aus dem Archiv holen. | "wiederhergestellt" could suggest recovering deleted chats; use the unarchive term |
| _locales/de/messages.json | `notice_unarchive_body` | Stelle sie nicht erneut wieder her. Warte ein paar Minuten und lade ChatGPT dann neu. | Hol sie nicht noch einmal aus dem Archiv. Warte ein paar Minuten und lade ChatGPT dann neu. | "wiederherstellen" for unarchive is ambiguous with recovering deleted chats |
| _locales/de/messages.json | `discard_batch` | Gespeicherten Vorgang verwerfen | Gespeicherten Eintrag verwerfen | Make clear only the local recovery record is discarded, not the chats or completed actions |
| copy/de.json | `site.features.title` | ChatGPT-Chats gesammelt löschen, archivieren und zurückholen | ChatGPT-Chats gesammelt löschen, archivieren und aus dem Archiv holen | "zurückholen" alone could suggest recovering deleted chats |
| copy/de.json | `store.description` | ChatGPT-Chats gesammelt löschen und archivieren – kostenlos. Chat Cleanup ergänzt chatgpt.com um ein Seitenpanel, in dem du viele Unterhaltungen auf einmal durchsuchen, filtern und auswählen, in einem Vorgang archivieren oder löschen, archivierte Chats aus dem Archiv holen und wichtige Chats schützen kannst.  KOSTENLOS, OHNE KÜNSTLICHE LIMITS • Alle aktuellen Funktionen sind kostenlos • Keine Beza … | ChatGPT-Chats gesammelt löschen und archivieren – kostenlos. Chat Cleanup ergänzt chatgpt.com um ein Seitenpanel, in dem du viele Unterhaltungen auf einmal durchsuchen, filtern und auswählen, in einem Vorgang archivieren oder löschen, archivierte Chats aus dem Archiv holen und wichtige Chats schützen kannst.  KOSTENLOS, OHNE KÜNSTLICHE LIMITS • Alle aktuellen Funktionen sind kostenlos • Keine Beza … | "hat kein Konto" reads as "no account"; a ChatGPT account is required, only no separate one |

### Stylistic improvements (14)

| File | Key | Previous | Revised | Reason |
|---|---|---|---|---|
| _locales/de/messages.json | `ext_description` | Gratis ChatGPT-Chats gesammelt löschen und archivieren. Suchen, filtern, aus dem Archiv holen. Ohne Extra-Konto oder Bezahllimits. | ChatGPT-Chats gratis gesammelt löschen & archivieren. Suchen, filtern, aus dem Archiv holen. Kein Zusatzkonto, keine Bezahlschranke. | Mirror store.summary (removes unnatural "Extra-Konto"/"Bezahllimits") |
| _locales/de/messages.json | `lock_remove` | Deinen Schutz entfernen | Schutz aufheben | Idiomatic "unprotect" |
| _locales/de/messages.json | `why_manual` | Du hast diesen Chat hier geschützt. Entferne den Schutz über das Schloss in der Zeile. | Du hast diesen Chat hier geschützt. Über das Schloss in der Zeile hebst du den Schutz auf. | Consistent "Schutz aufheben" wording |
| _locales/de/messages.json | `result_kicker_archive_done` | Warte, bis ChatGPT aktualisiert | Warte, bis ChatGPT aktualisiert ist | "bis ChatGPT aktualisiert" is ungrammatical (missing object) |
| copy/de.json | `store.summary` | Gratis ChatGPT-Chats gesammelt löschen und archivieren. Suchen, filtern, aus dem Archiv holen. Ohne Extra-Konto oder Bezahllimits. | ChatGPT-Chats gratis gesammelt löschen & archivieren. Suchen, filtern, aus dem Archiv holen. Kein Zusatzkonto, keine Bezahlschranke. | Replace unnatural "Extra-Konto"/"Bezahllimits" with idiomatic "Zusatzkonto"/"Bezahlschranke" |
| copy/de.json | `screens.bulk.pill` | Gratis · Ohne Paywall · Kein Extra-Konto | Gratis · Ohne Paywall · Kein Zusatzkonto | "Extra-Konto" is unidiomatic; same length |
| copy/de.json | `site.hero.trust.0` | Gratis löschen – ohne Bezahllimit | Gratis löschen ohne Bezahlschranke | "ohne Bezahllimit" unidiomatic; fits 34 chars |
| copy/de.json | `site.features.items.1.text` | Wähle viele Chats aus und lösche sie in einem Vorgang – kostenlos, ohne bezahltes Limit – nach einer Bestätigung mit genauer Anzahl und allen Titeln. | Wähle viele Chats aus und lösche sie in einem Vorgang – kostenlos und ohne Bezahlschranke – nach einer Bestätigung mit genauer Anzahl und allen Titeln. | "ohne bezahltes Limit" is unidiomatic |
| copy/de.json | `site.features.items.3.title` | Archiv-Verwaltung | Archiv verwalten | "Archiv-Verwaltung" sounds bureaucratic |
| copy/de.json | `site.archive.more` | Mehr über die Archiv-Verwaltung | Mehr zum Archiv-Tab | Drop stiff "Archiv-Verwaltung" |
| copy/de.json | `site.privacy.title` | Privat von Grund auf. Vorsichtig von Anfang an. | Datenschutz von Grund auf. Umsichtig bei jedem Schritt. | Literal "Privat von Grund auf. Vorsichtig von Anfang an." reads unnatural |
| copy/de.json | `site.faq.items.4.q` | Kann ich mehrere archivierte Chats auf einmal zurückholen? | Kann ich mehrere archivierte Chats auf einmal aus dem Archiv holen? | Consistent unarchive term; avoid recovery connotation |
| copy/de.json | `site.faq.items.10.a.0` | Ja. Alle aktuellen Funktionen sind kostenlos, und es gibt kein bezahltes Limit dafür, wie viele Chats du löschen oder archivieren kannst. ChatGPT kann sehr große Vorgänge verlangsamen; Chat Cleanup wartet dann und versucht es erneut oder pausiert, damit du später fortsetzen kannst. | Ja. Alle aktuellen Funktionen sind kostenlos, und wie viele Chats du löschen oder archivieren kannst, ist nicht durch eine Bezahlschranke begrenzt. ChatGPT kann sehr große Vorgänge verlangsamen; Chat Cleanup wartet dann und versucht es erneut oder pausiert, damit du später fortsetzen kannst. | "kein bezahltes Limit" unidiomatic |
| copy/de.json | `store.description` | ChatGPT-Chats gesammelt löschen und archivieren – kostenlos. Chat Cleanup ergänzt chatgpt.com um ein Seitenpanel, in dem du viele Unterhaltungen auf einmal durchsuchen, filtern und auswählen, in einem Vorgang archivieren oder löschen, archivierte Chats aus dem Archiv holen und wichtige Chats schützen kannst.  KOSTENLOS, OHNE KÜNSTLICHE LIMITS • Alle aktuellen Funktionen sind kostenlos • Kein bezah … | ChatGPT-Chats gesammelt löschen und archivieren – kostenlos. Chat Cleanup ergänzt chatgpt.com um ein Seitenpanel, in dem du viele Unterhaltungen auf einmal durchsuchen, filtern und auswählen, in einem Vorgang archivieren oder löschen, archivierte Chats aus dem Archiv holen und wichtige Chats schützen kannst.  KOSTENLOS, OHNE KÜNSTLICHE LIMITS • Alle aktuellen Funktionen sind kostenlos • Keine Beza … | "Kein bezahltes Limit" unidiomatic |

## Russian (`ru`)

### Semantic corrections (64)

| File | Key | Previous | Revised | Reason |
|---|---|---|---|---|
| _locales/ru/messages.json | `ext_description` | Бесплатное массовое удаление и архивация чатов ChatGPT. Поиск, фильтры, восстановление. Без отдельного аккаунта и платных лимитов. | Бесплатное массовое удаление и архивация чатов ChatGPT. Поиск, фильтры, управление архивом. Без регистрации и платных лимитов. | generated from store.summary; 'восстановление' next to deletion could suggest recovering deleted chats |
| _locales/ru/messages.json | `news_030` | Новое: вкладка «Архив», чтобы разархивировать или удалять архивированные чаты, более простые фильтры и светлая тема. | Новое: вкладка «Архив», где можно вернуть чаты из архива или удалить их, более простые фильтры и светлая тема. | unarchive terminology: 'Вернуть из архива' |
| _locales/ru/messages.json | `filters_clear_all` | Очистить все | Сбросить все | 'Очистить все' in a deletion tool can read as clearing chats; this resets filters |
| _locales/ru/messages.json | `unarchive` | Разархивировать | Вернуть из архива | unarchive terminology per product owner |
| _locales/ru/messages.json | `unarchive_n` | Разархивировать {n} | Вернуть {n} из архива | unarchive terminology per product owner |
| _locales/ru/messages.json | `batch_rejected` | Сохранённый пакет очистки не удалось проверить, и он не будет возобновлён ({reason}). Ничего не изменено. Очистка по-прежнему работает; удалите запись, чтобы скрыть это сообщение. | Сохранённую операцию не удалось проверить, она не будет продолжена ({reason}). Ничего не изменено. Chat Cleanup работает как обычно; чтобы скрыть это сообщение, забудьте сохранённую запись — чаты это не затронет. | 'пакет' -> 'операция'; make clear discarding the record does not touch chats |
| _locales/ru/messages.json | `batch_rejected_storage_unavailable` | локальное хранилище для восстановления недоступно | локальное хранилище для продолжения операций недоступно | 'восстановление' could suggest recovering chats; it is recovery of the operation |
| _locales/ru/messages.json | `batch_rejected_other_account` | сохранённый пакет относится к другому аккаунту или рабочему пространству ChatGPT | сохранённая операция относится к другому аккаунту или рабочему пространству ChatGPT | 'пакет' -> 'операция' |
| _locales/ru/messages.json | `discard_batch` | Удалить сохранённый пакет | Забыть сохранённую операцию | 'Удалить сохранённый пакет' could read as deleting chats; discard only removes the local record |
| _locales/ru/messages.json | `discard_failed` | Не удалось удалить — перезагрузите страницу и повторите попытку | Не удалось забыть операцию — перезагрузите страницу и повторите попытку | consistent with discard_batch; avoid 'удалить' |
| _locales/ru/messages.json | `batch_kept` | Незавершённый пакет сохранён. Откройте панель снова, чтобы возобновить его, или удалите только его запись для восстановления. | Незавершённая операция сохранена. Откройте панель снова, чтобы продолжить её, или забудьте только её локальную запись — чаты и уже выполненные действия это не затронет. | 'пакет' -> 'операция'; make unmistakable that discarding does not delete chats or undo actions |
| _locales/ru/messages.json | `consent_body` | Chat Cleanup считывает названия чатов, даты, статус закрепления и проекта, ID вашего аккаунта ChatGPT и данные аутентификации сеанса, чтобы показывать и обрабатывать вашу историю. В этом профиле Chrome сохраняются ID защищённых чатов, а также названия и ID чатов из незавершённых пакетов.  Данные отправляются только в ChatGPT и никогда — разработчику. После того как вы подтвердите пакет, для провер … | Chat Cleanup считывает названия чатов, даты, статус закрепления и проекта, ID вашего аккаунта ChatGPT и данные аутентификации сеанса, чтобы показывать и обрабатывать вашу историю. В этом профиле Chrome сохраняются ID защищённых чатов, а также названия и ID чатов из незавершённых операций.  Данные отправляются только в ChatGPT и никогда — разработчику. После того как вы подтвердите операцию, для пр … | 'пакет' -> 'операция' |
| _locales/ru/messages.json | `resume_unarchive_title_one` | Продолжить разархивацию {n} чата? | Продолжить возврат {n} чата из архива? | unarchive terminology |
| _locales/ru/messages.json | `resume_unarchive_title_few` | Продолжить разархивацию {n} чатов? | Продолжить возврат {n} чатов из архива? | unarchive terminology |
| _locales/ru/messages.json | `resume_unarchive_title_many` | Продолжить разархивацию {n} чатов? | Продолжить возврат {n} чатов из архива? | unarchive terminology |
| _locales/ru/messages.json | `resume_unarchive_title_other` | Продолжить разархивацию {n} чата? | Продолжить возврат {n} чата из архива? | unarchive terminology |
| _locales/ru/messages.json | `resume_body` | Незавершённый пакет от {date} был прерван. Уже обработано {settled} из {total}; повторно они обрабатываться не будут. | Операция от {date} была прервана. Уже обработано {settled} из {total}; повторно они обрабатываться не будут. | 'пакет' -> 'операция' |
| _locales/ru/messages.json | `archive_body` | Архивированные чаты остаются в вашем аккаунте, их можно восстановить в настройках ChatGPT. | Архивированные чаты остаются в вашем аккаунте, их можно вернуть из архива в настройках ChatGPT. | unarchive terminology; avoid 'восстановить' |
| _locales/ru/messages.json | `unarchive_title_one` | Разархивировать {n} чат? | Вернуть {n} чат из архива? | unarchive terminology |
| _locales/ru/messages.json | `unarchive_title_few` | Разархивировать {n} чата? | Вернуть {n} чата из архива? | unarchive terminology |
| _locales/ru/messages.json | `unarchive_title_many` | Разархивировать {n} чатов? | Вернуть {n} чатов из архива? | unarchive terminology |
| _locales/ru/messages.json | `unarchive_title_other` | Разархивировать {n} чата? | Вернуть {n} чата из архива? | unarchive terminology |
| _locales/ru/messages.json | `lock_remove` | Снять вашу защиту | Снять защиту | unprotect terminology per product owner |
| _locales/ru/messages.json | `batch_items_aria` | Чаты в этом пакете | Чаты в этой операции | 'пакет' -> 'операция' |
| _locales/ru/messages.json | `progress_unarchive` | Разархивация {done}/{total} | Возврат из архива {done}/{total} | unarchive terminology |
| _locales/ru/messages.json | `result_unarchived_one` | Разархивирован {n} чат | Возвращён из архива {n} чат | unarchive terminology |
| _locales/ru/messages.json | `result_unarchived_few` | Разархивировано {n} чата | Возвращено из архива {n} чата | unarchive terminology |
| _locales/ru/messages.json | `result_unarchived_many` | Разархивировано {n} чатов | Возвращено из архива {n} чатов | unarchive terminology |
| _locales/ru/messages.json | `result_unarchived_other` | Разархивировано {n} чата | Возвращено из архива {n} чата | unarchive terminology |
| _locales/ru/messages.json | `result_unarchive_partial` | Разархивировано чатов: {done} из {total}. | Возвращено из архива чатов: {done} из {total}. | unarchive terminology |
| _locales/ru/messages.json | `notice_unarchive_body` | Не разархивируйте их повторно. Подождите несколько минут, затем перезагрузите ChatGPT. | Не повторяйте возврат из архива. Подождите несколько минут, затем перезагрузите ChatGPT. | unarchive terminology |
| _locales/ru/messages.json | `halt_rate_limit` | ChatGPT ограничил частоту запросов для аккаунта, поэтому пакет остановлен. Ничего не потеряно — подождите несколько минут, снова откройте эту панель и продолжите. | ChatGPT ограничил частоту запросов для аккаунта, поэтому операция остановлена. Прогресс сохранён — подождите несколько минут, снова откройте эту панель и продолжите. | 'пакет' -> 'операция'; 'Ничего не потеряно' -> 'Прогресс сохранён' (follows en change, no loss guarantee) |
| _locales/ru/messages.json | `halt_signed_out` | Сеанс ChatGPT завершён, поэтому пакет остановлен. Перезагрузите страницу, войдите, затем снова откройте эту панель и продолжите. | Сеанс ChatGPT завершён, поэтому операция остановлена. Перезагрузите страницу, войдите, затем снова откройте эту панель и продолжите. | 'пакет' -> 'операция' |
| _locales/ru/messages.json | `halt_account_changed` | Сменился аккаунт или рабочее пространство ChatGPT, поэтому пакет остановлен. Перезагрузите страницу и проверьте сохранённый пакет в исходном аккаунте. | Сменился аккаунт или рабочее пространство ChatGPT, поэтому операция остановлена. Перезагрузите страницу и проверьте сохранённую операцию в исходном аккаунте. | 'пакет' -> 'операция' |
| _locales/ru/messages.json | `halt_no_durable_state` | Не удалось сохранить прогресс, поэтому пакет остановлен до продолжения работы. Перезагрузите страницу и проверьте сохранённый пакет, прежде чем продолжить. | Не удалось сохранить прогресс, поэтому операция остановлена, прежде чем продолжить работу. Перезагрузите страницу и проверьте сохранённую операцию, прежде чем продолжить её. | 'пакет' -> 'операция' |
| _locales/ru/messages.json | `error_deleted_not_unarchived` | чат был удалён; он не разархивирован | чат был удалён; он не возвращён из архива | unarchive terminology |
| _locales/ru/messages.json | `error_no_effect_unarchive` | разархивация не применилась | возврат из архива не применился | unarchive terminology |
| copy/ru.json | `screens.overview.text` | Ищите, фильтруйте, архивируйте, восстанавливайте и удаляйте чаты. | Ищите, фильтруйте, архивируйте, возвращайте из архива и удаляйте чаты. | unarchive terminology; 'восстанавливать' next to deletion could suggest recovering deleted chats |
| copy/ru.json | `screens.bulk.headline` | Массово удаляйте и архивируйте чаты *бесплатно* | Массово удаляйте и архивируйте чаты ChatGPT *бесплатно* | product owner: headline must include ChatGPT |
| copy/ru.json | `screens.bulk.text` | Находите, упорядочивайте и восстанавливайте свои чаты. | Находите, упорядочивайте и возвращайте чаты из архива. | unarchive terminology; 'восстанавливать' next to deletion could suggest recovering deleted chats |
| copy/ru.json | `screens.archive.text` | Находите, восстанавливайте или удаляйте архивированные чаты массово. | Находите архивированные чаты, массово возвращайте их из архива или удаляйте. | unarchive terminology; 'восстанавливать' next to deletion could suggest recovering deleted chats |
| copy/ru.json | `screens.safety.text` | Защищённые чаты по умолчанию пропускаются. Каждый пакет вы проверяете до запуска. | Защищённые чаты по умолчанию пропускаются. Перед запуском вы проверяете список чатов. | 'пакет' -> natural Russian ('операция' / 'список чатов') |
| copy/ru.json | `site.meta.description` | Бесплатное расширение для Chrome: массовое удаление и архивация чатов ChatGPT. Поиск и фильтры, восстановление из архива и защита важных чатов. | Бесплатное расширение для Chrome: массовое удаление и архивация чатов ChatGPT. Поиск и фильтры, управление архивом и защита важных чатов. | unarchive terminology; 'восстанавливать' next to deletion could suggest recovering deleted chats |
| copy/ru.json | `site.meta.ogDescription` | Поиск, фильтры, массовое удаление, архивация и восстановление чатов ChatGPT — всё в одном месте. Бесплатное расширение для Chrome. | Поиск, фильтры, массовое удаление и архивация чатов ChatGPT, управление архивом — всё в одном месте. Бесплатное расширение для Chrome. | unarchive terminology; 'восстанавливать' next to deletion could suggest recovering deleted chats |
| copy/ru.json | `site.hero.lede` | Ищите, фильтруйте, массово удаляйте, архивируйте и восстанавливайте чаты — всё в одном месте. | Ищите, фильтруйте, массово удаляйте, архивируйте и возвращайте чаты из архива — всё в одном месте. | unarchive terminology; 'восстанавливать' next to deletion could suggest recovering deleted chats |
| copy/ru.json | `site.hero.trust[0]` | Массовое удаление без доплат | Бесплатное массовое удаление | 'без доплат' implies a base price; the feature is free |
| copy/ru.json | `site.features.title` | Массовое удаление, архивация и восстановление чатов ChatGPT | Массовое удаление и архивация чатов ChatGPT, управление архивом | unarchive terminology; 'восстанавливать' next to deletion could suggest recovering deleted chats |
| copy/ru.json | `site.features.items[3].title` | Менеджер архива | Управление архивом | product owner term 'Управление архивом' |
| copy/ru.json | `site.features.items[3].text` | Ваши архивированные чаты в одном списке: восстанавливайте или удаляйте сразу несколько. | Ваши архивированные чаты в одном списке: возвращайте из архива или удаляйте сразу несколько. | unarchive terminology; 'восстанавливать' next to deletion could suggest recovering deleted chats |
| copy/ru.json | `site.features.items[5].title` | Пакеты можно продолжить | Продолжение прерванных операций | resume terminology per product owner |
| copy/ru.json | `site.archive.points[2]` | Возвращайте несколько чатов в историю одним пакетом. | Возвращайте из архива сразу несколько чатов. | unarchive terminology; 'восстанавливать' next to deletion could suggest recovering deleted chats |
| copy/ru.json | `site.archive.more` | Подробнее о менеджере архива | Подробнее об управлении архивом | product owner term 'Управление архивом' |
| copy/ru.json | `site.archive.alt` | Вкладка «Архив» в Chat Cleanup: десять архивированных чатов, три из них выбраны, видны кнопки «Разархивировать 3» и «Удалить 3». | Вкладка «Архив» в Chat Cleanup: десять архивированных чатов, три из них выбраны, видны кнопки «Вернуть 3 из архива» и «Удалить 3». | matches new unarchive button label |
| copy/ru.json | `site.how.steps[2].title` | Проверьте и действуйте | Проверьте список чатов и действуйте | review-step terminology per product owner |
| copy/ru.json | `site.how.steps[2].text` | Архивируйте, восстанавливайте или удаляйте. В подтверждении видно, сколько чатов затронуто, и их список; для удаления есть отдельное предупреждение. Следите за прогрессом по каждому чату. | Архивируйте, возвращайте из архива или удаляйте. В подтверждении видно, сколько чатов затронуто, и их список; для удаления есть отдельное предупреждение. Следите за прогрессом по каждому чату. | unarchive terminology; 'восстанавливать' next to deletion could suggest recovering deleted chats |
| copy/ru.json | `site.privacy.safetyPoints[2]` | Прерванные пакеты сохраняются в браузере — их можно продолжить или отменить. | Прерванные операции сохраняются в браузере: их можно продолжить или забыть. Уже выполненные действия при этом не отменяются. | 'отменить' implied undoing completed actions; discard only forgets the record |
| copy/ru.json | `site.faq.items[1].a[0]` | Да. Выберите чаты и нажмите «Архивировать». Они исчезнут из боковой панели, но останутся в вашем аккаунте, и позже их можно восстановить на вкладке «Архив». | Да. Выберите чаты и нажмите «Архивировать». Они исчезнут из боковой панели, но останутся в вашем аккаунте, и позже их можно вернуть из архива на вкладке «Архив». | unarchive terminology; 'восстанавливать' next to deletion could suggest recovering deleted chats |
| copy/ru.json | `site.faq.items[3].a[0]` | Перейдите на вкладку «Архив». В ней собраны ваши архивированные чаты, включая чаты из проектов, с теми же поиском и фильтрами, что и для истории. Оттуда чаты можно восстановить или удалить навсегда. Если ChatGPT вернёт только часть списка, панель покажет предупреждение. | Перейдите на вкладку «Архив». В ней собраны ваши архивированные чаты, включая чаты из проектов, с теми же поиском и фильтрами, что и для истории. Оттуда чаты можно вернуть из архива или удалить навсегда. Если ChatGPT вернёт только часть списка, панель покажет предупреждение. | unarchive terminology; 'восстанавливать' next to deletion could suggest recovering deleted chats |
| copy/ru.json | `site.faq.items[4].q` | Как разархивировать несколько чатов сразу? | Как вернуть из архива несколько чатов сразу? | unarchive terminology; 'восстанавливать' next to deletion could suggest recovering deleted chats |
| copy/ru.json | `site.faq.items[4].a[0]` | На вкладке «Архив» выберите чаты и нажмите «Разархивировать». После подтверждения они вернутся в вашу историю. Боковая панель ChatGPT может показать их только через несколько минут. | На вкладке «Архив» выберите чаты и нажмите «Вернуть из архива». После подтверждения они вернутся в вашу историю. Боковая панель ChatGPT может показать их только через несколько минут. | matches new button label |
| copy/ru.json | `site.faq.items[6].a[0]` | Архивация убирает чат из истории, не удаляя его: восстановить его можно в любой момент. Удаление необратимо, его нельзя отменить. | Архивация убирает чат из истории, не удаляя его: вернуть его из архива можно в любой момент. Удаление необратимо, его нельзя отменить. | unarchive terminology; 'восстанавливать' next to deletion could suggest recovering deleted chats |
| copy/ru.json | `store.summary` | Бесплатное массовое удаление и архивация чатов ChatGPT. Поиск, фильтры, восстановление. Без отдельного аккаунта и платных лимитов. | Бесплатное массовое удаление и архивация чатов ChatGPT. Поиск, фильтры, управление архивом. Без регистрации и платных лимитов. | 'восстановление' next to deletion could suggest recovering deleted chats; 'Управление архивом' |
| copy/ru.json | `store.description` | Массовое удаление и архивация чатов ChatGPT — бесплатно. Chat Cleanup добавляет на chatgpt.com боковую панель, где можно искать, фильтровать и выбирать много чатов сразу, архивировать или удалять их одним пакетом, восстанавливать архивированные чаты и не трогать важные.  БЕСПЛАТНО, БЕЗ ИСКУССТВЕННЫХ ОГРАНИЧЕНИЙ • Все текущие функции бесплатны • Никаких платных ограничений на количество выбранных,  … | Массовое удаление и архивация чатов ChatGPT — бесплатно. Chat Cleanup добавляет на chatgpt.com боковую панель, где можно искать, фильтровать и выбирать много чатов сразу, архивировать или удалять их за одну операцию, возвращать чаты из архива и не трогать важные.  БЕСПЛАТНО, БЕЗ ИСКУССТВЕННЫХ ОГРАНИЧЕНИЙ • Все текущие функции бесплатны • Никаких платных ограничений на количество выбранных, архивир … | unarchive/resume/review terminology; 'пакет' -> 'операция'; 'нет аккаунта' could read as no ChatGPT account needed |
| copy/ru.json | `screens.bulk.pill` | Бесплатно · Без платных лимитов | Без платных лимитов и регистрации | Every language must say no additional account; 'регистрации' is the natural short form, and the line must fit on one row ('бесплатно' is already in the headline) |

### Stylistic improvements (11)

| File | Key | Previous | Revised | Reason |
|---|---|---|---|---|
| _locales/ru/messages.json | `unarchive_body` | Разархивированные чаты вернутся в вашу историю ChatGPT. | Эти чаты вернутся в вашу историю ChatGPT. | drop 'Разархивированные' |
| _locales/ru/messages.json | `error_unresolved` | не удалось установить результат; не повторяется ({reason}) | не удалось подтвердить результат; повтор не выполнялся ({reason}) | clearer wording |
| copy/ru.json | `site.features.items[1].text` | Выберите много чатов и удалите их одним пакетом — бесплатно и без платных ограничений — после подтверждения с точным количеством и названиями. | Выберите много чатов и удалите их за одну операцию — бесплатно и без платных ограничений — после подтверждения с точным количеством и названиями. | 'пакет' -> natural Russian ('операция' / 'список чатов') |
| copy/ru.json | `site.features.items[5].text` | Большие пакеты обрабатываются в ровном темпе, каждая ошибка видна, при ограничении запросов со стороны ChatGPT расширение делает паузу, а после перезагрузки работу можно продолжить. | Большие операции выполняются в ровном темпе, каждая ошибка видна, при ограничении запросов со стороны ChatGPT расширение делает паузу, а после перезагрузки прерванную операцию можно продолжить. | 'пакет' -> natural Russian ('операция' / 'список чатов') |
| copy/ru.json | `site.privacy.privacyPoints[2]` | Локально в Chrome хранятся только собственные данные расширения: настройки, ID защищённых чатов и незавершённые пакеты (ID и названия чатов). | Локально в Chrome хранятся только собственные данные расширения: настройки, ID защищённых чатов и незавершённые операции (ID и названия чатов). | 'пакет' -> natural Russian ('операция' / 'список чатов') |
| copy/ru.json | `site.privacy.safetyPoints[0]` | Ничего не архивируется и не удаляется, пока вы не подтвердите точный пакет. | Ничего не архивируется и не удаляется, пока вы не проверите и не подтвердите список чатов. | 'пакет' -> natural Russian ('операция' / 'список чатов') |
| copy/ru.json | `site.faq.items[7].a[0]` | Нет. Удалённый чат исчезает из вашего аккаунта, и Chat Cleanup не может его вернуть. Поэтому перед каждым удалением вы сначала видите точный пакет. | Нет. Удалённый чат исчезает из вашего аккаунта, и Chat Cleanup не может его вернуть. Поэтому перед каждым удалением вы сначала видите точный список чатов. | 'пакет' -> natural Russian ('операция' / 'список чатов') |
| copy/ru.json | `site.faq.items[9].a[0]` | В ChatGPT есть пункт «Настройки → Управление данными → Удалить все чаты»: он удаляет всё, и это нельзя отменить. Chat Cleanup подойдёт, если вы хотите выбрать пакет чатов, а остальные оставить. | В ChatGPT есть пункт «Настройки → Управление данными → Удалить все чаты»: он удаляет всё, и это нельзя отменить. Chat Cleanup подойдёт, если вы хотите удалить только выбранные чаты, а остальные оставить. | 'пакет' -> natural Russian ('операция' / 'список чатов') |
| copy/ru.json | `site.faq.items[10].a[0]` | Да. Все текущие функции бесплатны, и платных ограничений на количество удаляемых или архивируемых чатов нет. ChatGPT может замедлять очень большие пакеты; тогда Chat Cleanup ждёт и повторяет попытку или ставит пакет на паузу, чтобы вы продолжили позже. | Да. Все текущие функции бесплатны, и платных ограничений на количество удаляемых или архивируемых чатов нет. ChatGPT может замедлять очень большие операции; тогда Chat Cleanup ждёт и повторяет попытку или приостанавливает операцию, чтобы вы продолжили позже. | 'пакет' -> natural Russian ('операция' / 'список чатов') |
| copy/ru.json | `site.faq.items[11].a[0]` | Нет. Расширение получает из ChatGPT названия и даты чатов, чтобы показать список. В вашем браузере оно хранит только свои данные: настройки, ID защищённых вами чатов и, пока пакет не завершён, ID и названия входящих в него чатов. Разработчику ничего не отправляется. | Нет. Расширение получает из ChatGPT названия и даты чатов, чтобы показать список. В вашем браузере оно хранит только свои данные: настройки, ID защищённых вами чатов и, пока операция не завершена, ID и названия входящих в неё чатов. Разработчику ничего не отправляется. | 'пакет' -> natural Russian ('операция' / 'список чатов') |
| copy/ru.json | `site.final.lede` | Бесплатное массовое удаление и архивация, без отдельного аккаунта. Ничего не изменится, пока вы не проверите пакет и не подтвердите его. | Бесплатное массовое удаление и архивация, без отдельного аккаунта. Ничего не изменится, пока вы не проверите список чатов и не подтвердите действие. | 'пакет' -> natural Russian ('операция' / 'список чатов') |

## Japanese (`ja`)

### Semantic corrections (19)

| File | Key | Previous | Revised | Reason |
|---|---|---|---|---|
| _locales/ja/messages.json | `ext_description` | ChatGPT のチャットを無料で一括削除・アーカイブ。検索・絞り込み・復元でチャットを管理できます。追加のアカウント不要、有料の制限もありません。 | ChatGPT のチャットを無料で一括削除・アーカイブ。検索・絞り込み・アーカイブ解除でチャットを管理できます。追加のアカウントも有料プランも不要です。 | Generated from store.summary; 復元 could suggest recovering deleted chats; 有料の制限 was a literal calque |
| _locales/ja/messages.json | `discard_batch` | 保存されたバッチを破棄 | 保存された記録を破棄 | Make clear discarding removes only the saved record, not chats |
| _locales/ja/messages.json | `batch_kept` | 未完了のバッチは保持されています。パネルを再度開いて再開するか、保存された復元用の記録のみを破棄してください。 | 未完了のバッチは保持されています。パネルを再度開いて再開するか、ローカルに保存された再開用の記録のみを破棄してください。 | 復元用 (restore) is ambiguous next to deletion; recovery record = 再開用, local only |
| copy/ja.json | `screens.overview.text` | 会話の検索、絞り込み、アーカイブ、復元、削除ができます。 | 会話の検索・絞り込み、アーカイブ（解除）や削除ができます。 | 復元 → unarchive; avoid implying recovery of deleted chats |
| copy/ja.json | `screens.bulk.text` | 会話を見つけて、管理し、復元できます。 | 会話の検索・管理・アーカイブ解除に対応。 | 復元 → アーカイブ解除; tighter marketing phrasing |
| copy/ja.json | `screens.bulk.pill` | 無料・有料制限なし・追加アカウント不要 | 無料・機能制限なし・追加アカウント不要 | 有料制限なし is an unnatural calque; 機能制限なし is the standard term for a free tool with nothing paywalled (does not claim unlimited) |
| copy/ja.json | `screens.archive.text` | アーカイブ済みの会話をまとめて検索・復元・削除できます。 | アーカイブ済みの会話を検索、一括でアーカイブ解除・削除。 | 復元 → アーカイブ解除 |
| copy/ja.json | `site.meta.description` | ChatGPT のチャットを無料で一括削除・アーカイブできる Chrome 拡張機能。履歴の検索・絞り込み、アーカイブ済みチャットの復元、重要なチャットの保護に対応。 | ChatGPT のチャットを無料で一括削除・アーカイブできる Chrome 拡張機能。履歴の検索・絞り込み、アーカイブ解除、重要なチャットの保護に対応。 | 復元 → アーカイブ解除 |
| copy/ja.json | `site.meta.ogDescription` | ChatGPT の会話の検索、絞り込み、一括削除、アーカイブ、復元をひとつの場所で。無料の Chrome 拡張機能です。 | ChatGPT の会話の検索、絞り込み、一括削除、アーカイブ、アーカイブ解除をひとつの場所で。無料の Chrome 拡張機能です。 | 復元 → アーカイブ解除 |
| copy/ja.json | `site.hero.lede` | 会話の検索、絞り込み、一括削除、アーカイブ、復元をひとつの場所で。 | 会話の検索、絞り込み、一括削除、アーカイブ、アーカイブ解除をひとつの場所で。 | 復元 → アーカイブ解除 |
| copy/ja.json | `site.hero.trust.0` | 一括削除が無料・有料制限なし | 一括削除が無料・機能制限なし | 有料制限なし is an unnatural calque; consistent with screens.bulk.pill |
| copy/ja.json | `site.features.title` | ChatGPT のチャットを一括削除・アーカイブ・復元 | ChatGPT のチャットを一括削除・アーカイブ・アーカイブ解除 | 復元 → アーカイブ解除 |
| copy/ja.json | `site.features.items.1.text` | 複数のチャットを選んで一度に削除。無料で、有料の制限もありません。確認画面で正確な件数とタイトルを確かめてから実行します。 | 複数のチャットを選んで一度に削除。無料で、件数を有料プランで制限することもありません。確認画面で正確な件数とタイトルを確かめてから実行します。 | 有料の制限 calque; state precisely that there is no paywall on count |
| copy/ja.json | `site.features.items.3.text` | アーカイブ済みのチャットを一覧で表示し、複数まとめて復元・削除できます。 | アーカイブ済みのチャットを一覧で表示し、まとめてアーカイブ解除・削除できます。 | 復元 → アーカイブ解除 |
| copy/ja.json | `site.how.steps.2.text` | アーカイブ、復元、削除のいずれかを選びます。確認画面には対象の件数と一覧が表示され、削除には専用の警告が出ます。進行状況は 1 件ずつ確認できます。 | アーカイブ、アーカイブ解除、削除のいずれかを選びます。確認画面には対象の件数と一覧が表示され、削除には専用の警告が出ます。進行状況は 1 件ずつ確認できます。 | 復元 → アーカイブ解除 |
| copy/ja.json | `site.faq.items.1.a.0` | はい。チャットを選択して「アーカイブ」を選びます。サイドバーからは消えますがアカウントには残り、後で「アーカイブ」タブから復元できます。 | はい。チャットを選択して「アーカイブ」を選びます。サイドバーからは消えますがアカウントには残り、後で「アーカイブ」タブからアーカイブ解除できます。 | 復元 → アーカイブ解除 |
| copy/ja.json | `site.faq.items.3.a.0` | 「アーカイブ」タブに切り替えます。プロジェクト内のものも含め、アーカイブ済みのチャットが表示され、履歴と同じ検索とフィルターを使えます。ここからチャットを復元したり、完全に削除したりできます。ChatGPT が一覧の一部しか返さなかった場合は、パネルに警告が表示されます。 | 「アーカイブ」タブに切り替えます。プロジェクト内のものも含め、アーカイブ済みのチャットが表示され、履歴と同じ検索とフィルターを使えます。ここからチャットをアーカイブ解除したり、完全に削除したりできます。ChatGPT が一覧の一部しか返さなかった場合は、パネルに警告が表示されます。 | 復元 → アーカイブ解除 |
| copy/ja.json | `store.summary` | ChatGPT のチャットを無料で一括削除・アーカイブ。検索・絞り込み・復元でチャットを管理できます。追加のアカウント不要、有料の制限もありません。 | ChatGPT のチャットを無料で一括削除・アーカイブ。検索・絞り込み・アーカイブ解除でチャットを管理できます。追加のアカウントも有料プランも不要です。 | 復元 → アーカイブ解除; 有料の制限 calque → 有料プラン不要 (accurate: no paywall) |
| copy/ja.json | `store.description` | ChatGPT のチャットを無料で一括削除・アーカイブ。Chat Cleanup は chatgpt.com にサイドパネルを追加し、多数の会話をまとめて検索、絞り込み、選択して、一度にアーカイブまたは削除できるようにします。アーカイブ済みのチャットの復元や、重要なチャットの保護にも対応しています。  【無料、不自然な制限なし】 • 現在のすべての機能が無料 • 選択、アーカイブ、削除できるチャットの数に有料の制限はありません • 追加のアカウントは不要 ChatGPT 側で、非常に大量の処理が遅くなる場合があります。その場合 Chat Cleanup は待機して再試行するか、一時停止して後で再開できるようにします。  【会話をすばやく見つける】 • チャットのタイトルを検索 • 最終更新（30 日以上前、90 日以上前、180 日以上前、1 年以上前）または期間を指定して絞り込み • 特 … | ChatGPT のチャットを無料で一括削除・アーカイブ。Chat Cleanup は chatgpt.com にサイドパネルを追加し、多数の会話をまとめて検索、絞り込み、選択して、一度にアーカイブまたは削除できるようにします。アーカイブ済みのチャットのアーカイブ解除や、重要なチャットの保護にも対応しています。  【無料・機能制限なし】 • 現在のすべての機能が無料 • 選択・アーカイブ・削除できるチャットの件数を、有料プランで制限することはありません • 追加のアカウントは不要 ChatGPT 側で、非常に大量の処理が遅くなる場合があります。その場合 Chat Cleanup は待機して再試行するか、一時停止して後で再開できるようにします。  【会話をすばやく見つける】 • チャットのタイトルを検索 • 最終更新（30 日以上前、90 日以上前、180 日以上前、1 年以上前）または期間を … | 復元 → アーカイブ解除 (x2); 不自然な制限/有料の制限 calques → 機能制限なし / 有料プランで制限しない; "no account" → no dedicated account (ChatGPT login is required) |

### Stylistic improvements (2)

| File | Key | Previous | Revised | Reason |
|---|---|---|---|---|
| _locales/ja/messages.json | `batch_rejected_storage_unavailable` | ローカルの復元用ストレージを利用できません | ローカルの再開用ストレージを利用できません | Avoid 復元 (could read as restoring chats); consistent with 再開用の記録 |
| copy/ja.json | `site.faq.items.10.a.0` | はい。現在のすべての機能を無料でお使いいただけます。削除・アーカイブできるチャットの数に有料の制限はありません。ChatGPT 側で非常に大量の処理が遅くなる場合がありますが、その際 Chat Cleanup は待機して再試行するか、一時停止して後で再開できるようにします。 | はい。現在のすべての機能を無料でお使いいただけます。削除・アーカイブできるチャットの件数を有料プランで制限することもありません。ChatGPT 側で非常に大量の処理が遅くなる場合がありますが、その際 Chat Cleanup は待機して再試行するか、一時停止して後で再開できるようにします。 | 有料の制限 calque → precise no-paywall statement |

## Korean (`ko`)

### Semantic corrections (25)

| File | Key | Previous | Revised | Reason |
|---|---|---|---|---|
| _locales/ko/messages.json | `ext_description` | ChatGPT 채팅을 무료로 일괄 삭제 및 보관하세요. 채팅 검색, 필터, 복원 및 관리. 별도 계정이나 유료 제한이 없습니다. | ChatGPT 채팅을 무료로 일괄 삭제하고 보관하세요. 채팅 검색, 필터, 보관 해제 및 관리. 별도 계정 가입이나 기능 제한이 없습니다. | Synced with store.summary (unarchive wording, natural "no paid limits") |
| _locales/ko/messages.json | `archive_body` | 보관된 채팅은 계정에 남아 있으며 ChatGPT 설정에서 복원할 수 있습니다. | 보관된 채팅은 계정에 남아 있으며 ChatGPT 설정에서 보관 해제할 수 있습니다. | 복원 could suggest recovering deleted chats; use 보관 해제 |
| _locales/ko/messages.json | `batch_rejected` | 저장된 정리 작업을 확인할 수 없어 재개하지 않습니다({reason}). 변경된 내용은 없습니다. 정리 기능은 계속 사용할 수 있으며, 이 메시지를 숨기려면 기록을 삭제하세요. | 저장된 정리 작업을 확인할 수 없어 재개하지 않습니다({reason}). 변경된 내용은 없습니다. 정리 기능은 계속 사용할 수 있으며, 이 메시지를 숨기려면 복구 정보를 지우세요(채팅은 삭제되지 않습니다). | "기록을 삭제하세요" read as "delete your history"; discard only removes the recovery record |
| _locales/ko/messages.json | `batch_rejected_invalid_record` | 저장된 기록이 잘못되었거나 지원되지 않는 버전임 | 저장된 복구 정보가 잘못되었거나 지원되지 않는 버전임 | Avoid 기록 (= chat history) for the recovery record |
| _locales/ko/messages.json | `discard_batch` | 저장된 작업 삭제 | 복구 정보 지우기 | "저장된 작업 삭제" could read as deleting chats; it only discards the local recovery record |
| _locales/ko/messages.json | `discard_failed` | 삭제하지 못했습니다 — 페이지를 새로고침한 후 다시 시도하세요 | 복구 정보를 지우지 못했습니다 — 페이지를 새로고침한 후 다시 시도하세요 | Bare "삭제하지 못했습니다" could be read as a chat deletion failure |
| _locales/ko/messages.json | `batch_kept` | 완료되지 않은 작업을 유지했습니다. 패널을 다시 열어 재개하거나, 저장된 복구 기록만 삭제하세요. | 완료되지 않은 작업을 유지했습니다. 패널을 다시 열어 재개하거나, 저장된 복구 정보만 지우세요(채팅에는 영향이 없습니다). | Make unmistakable that discarding does not delete chats |
| copy/ko.json | `screens.overview.text` | 대화를 검색, 필터링, 보관, 복원, 삭제하세요. | 대화를 검색, 필터링, 보관, 보관 해제, 삭제하세요. | 복원 → 보관 해제: 복원 could suggest recovering deleted chats |
| copy/ko.json | `screens.bulk.text` | 대화를 찾고, 관리하고, 복원하세요. | 대화를 찾고 관리하고 보관 해제하세요. | 복원 → 보관 해제: 복원 could suggest recovering deleted chats |
| copy/ko.json | `screens.bulk.pill` | 무료 · 유료 제한 없음 · 계정 불필요 | 무료 · 기능 제한 없음 · 별도 계정 불필요 | 계정 불필요 was misleading (a ChatGPT account is required); 유료 제한 없음 unnatural |
| copy/ko.json | `screens.archive.text` | 보관된 대화를 찾아 한 번에 복원하거나 삭제하세요. | 보관된 대화를 찾아 한 번에 보관 해제하거나 삭제하세요. | 복원 → 보관 해제: 복원 could suggest recovering deleted chats |
| copy/ko.json | `site.meta.description` | ChatGPT 채팅을 일괄 삭제하고 보관하는 무료 Chrome 확장 프로그램. 기록을 검색·필터링하고, 보관된 채팅을 복원하고, 중요한 채팅은 보호하세요. | ChatGPT 채팅을 일괄 삭제하고 보관하는 무료 Chrome 확장 프로그램. 기록을 검색·필터링하고, 보관된 채팅을 보관 해제하고, 중요한 채팅은 보호하세요. | 복원 → 보관 해제: 복원 could suggest recovering deleted chats |
| copy/ko.json | `site.meta.ogDescription` | ChatGPT 대화를 한곳에서 검색, 필터링, 일괄 삭제, 보관, 복원하세요. 무료 Chrome 확장 프로그램. | ChatGPT 대화를 한곳에서 검색, 필터링하고 일괄 삭제, 보관, 보관 해제하세요. 무료 Chrome 확장 프로그램. | 복원 → 보관 해제: 복원 could suggest recovering deleted chats |
| copy/ko.json | `site.hero.lede` | 대화를 한곳에서 검색, 필터링, 일괄 삭제, 보관, 복원하세요. | 대화를 한곳에서 검색, 필터링하고 일괄 삭제, 보관, 보관 해제하세요. | 복원 → 보관 해제: 복원 could suggest recovering deleted chats |
| copy/ko.json | `site.features.title` | ChatGPT 채팅 일괄 삭제, 보관, 복원 | ChatGPT 채팅 일괄 삭제, 보관, 보관 해제 | 복원 → 보관 해제: 복원 could suggest recovering deleted chats |
| copy/ko.json | `site.features.items.3.text` | 보관된 채팅을 한 목록에서 보고, 여러 개를 한 번에 복원하거나 삭제하세요. | 보관된 채팅을 한 목록에서 보고, 여러 개를 한 번에 보관 해제하거나 삭제하세요. | 복원 → 보관 해제: 복원 could suggest recovering deleted chats |
| copy/ko.json | `site.archive.points.2` | 여러 채팅을 한 번에 기록으로 복원하세요. | 여러 채팅을 한 번에 보관 해제해 기록으로 되돌리세요. | 복원 → 보관 해제: 복원 could suggest recovering deleted chats |
| copy/ko.json | `site.how.steps.2.text` | 보관, 복원 또는 삭제하세요. 확인 창에 대상 채팅 수와 목록이 표시되며, 삭제에는 별도의 경고가 나타납니다. 진행 상황을 채팅별로 확인할 수 있습니다. | 보관, 보관 해제 또는 삭제하세요. 확인 창에 대상 채팅 수와 목록이 표시되며, 삭제에는 별도의 경고가 나타납니다. 진행 상황을 채팅별로 확인할 수 있습니다. | 복원 → 보관 해제: 복원 could suggest recovering deleted chats |
| copy/ko.json | `site.privacy.safetyPoints.2` | 중단된 작업은 브라우저에 저장되므로 이어서 진행하거나 취소할 수 있습니다. | 중단된 작업은 브라우저에 저장되므로 이어서 진행하거나, 저장된 복구 정보만 지울 수 있습니다. | 취소 could suggest undoing completed actions; discard only removes the recovery record |
| copy/ko.json | `site.faq.items.1.a.0` | 네. 채팅을 선택하고 보관을 선택하세요. 사이드바에서는 사라지지만 계정에는 남아 있으며, 나중에 보관함 탭에서 복원할 수 있습니다. | 네. 채팅을 선택하고 보관을 선택하세요. 사이드바에서는 사라지지만 계정에는 남아 있으며, 나중에 보관함 탭에서 보관 해제할 수 있습니다. | 복원 → 보관 해제: 복원 could suggest recovering deleted chats |
| copy/ko.json | `site.faq.items.3.a.0` | 보관함 탭으로 전환하세요. 프로젝트의 채팅을 포함해 보관된 채팅이 표시되며, 기록과 같은 검색과 필터를 사용할 수 있습니다. 여기서 채팅을 복원하거나 영구적으로 삭제할 수 있습니다. ChatGPT가 목록의 일부만 반환하면 패널에 경고가 표시됩니다. | 보관함 탭으로 전환하세요. 프로젝트의 채팅을 포함해 보관된 채팅이 표시되며, 기록과 같은 검색과 필터를 사용할 수 있습니다. 여기서 채팅을 보관 해제하거나 영구적으로 삭제할 수 있습니다. ChatGPT가 목록의 일부만 반환하면 패널에 경고가 표시됩니다. | 복원 → 보관 해제: 복원 could suggest recovering deleted chats |
| copy/ko.json | `site.faq.items.4.q` | 보관된 대화 여러 개를 한 번에 복원할 수 있나요? | 보관된 대화 여러 개를 한 번에 보관 해제할 수 있나요? | 복원 → 보관 해제: 복원 could suggest recovering deleted chats |
| copy/ko.json | `site.faq.items.6.a.0` | 보관은 채팅을 삭제하지 않고 기록에서 옮기는 것으로, 언제든지 복원할 수 있습니다. 삭제는 영구적이며 되돌릴 수 없습니다. | 보관은 채팅을 삭제하지 않고 기록에서 옮기는 것으로, 언제든지 보관 해제할 수 있습니다. 삭제는 영구적이며 되돌릴 수 없습니다. | 복원 → 보관 해제: 복원 could suggest recovering deleted chats |
| copy/ko.json | `store.summary` | ChatGPT 채팅을 무료로 일괄 삭제 및 보관하세요. 채팅 검색, 필터, 복원 및 관리. 별도 계정이나 유료 제한이 없습니다. | ChatGPT 채팅을 무료로 일괄 삭제하고 보관하세요. 채팅 검색, 필터, 보관 해제 및 관리. 별도 계정 가입이나 기능 제한이 없습니다. | 복원 → 보관 해제; 유료 제한 → 기능 제한 (natural, not "unlimited") |
| copy/ko.json | `store.description` | ChatGPT 채팅을 무료로 일괄 삭제하고 보관하세요. Chat Cleanup은 chatgpt.com에 사이드 패널을 추가합니다. 여러 대화를 한 번에 검색, 필터링, 선택하고, 한 번의 작업으로 보관하거나 삭제하고, 보관된 채팅을 복원하고, 중요한 채팅은 건드리지 않도록 보호할 수 있습니다.  인위적인 제한 없는 무료 • 현재 모든 기능이 무료입니다 • 선택, 보관, 삭제할 수 있는 채팅 수에 유료 제한이 없습니다 • 별도 계정이 필요 없습니다 매우 큰 작업은 ChatGPT 자체가 속도를 늦출 수 있습니다. 이 경우 Chat Cleanup이 기다렸다가 다시 시도하거나, 나중에 이어서 진행할 수 있도록 일시 중지합니다.  대화를 빠르게 찾기 • 채팅 제목 검색 • 마지막 활동(30일, 90일, 180일 또는 … | ChatGPT 채팅을 무료로 일괄 삭제하고 보관하세요. Chat Cleanup은 chatgpt.com에 사이드 패널을 추가합니다. 여러 대화를 한 번에 검색, 필터링, 선택하고, 한 번의 작업으로 보관하거나 삭제하고, 보관된 채팅을 보관 해제하고, 중요한 채팅은 건드리지 않도록 보호할 수 있습니다.  기능 제한 없이 무료 • 현재 모든 기능이 무료입니다 • 선택, 보관, 삭제할 수 있는 채팅 수를 유료 플랜으로 제한하지 않습니다 • 별도 계정이 필요 없습니다 매우 큰 작업은 ChatGPT 자체가 속도를 늦출 수 있습니다. 이 경우 Chat Cleanup이 기다렸다가 다시 시도하거나, 나중에 이어서 진행할 수 있도록 일시 중지합니다.  대화를 빠르게 찾기 • 채팅 제목 검색 • 마지막 활동(30일, 90일,  … | 복원 → 보관 해제; natural wording for "without artificial/paid limits"; "no account" → "no separate account" |

### Stylistic improvements (3)

| File | Key | Previous | Revised | Reason |
|---|---|---|---|---|
| copy/ko.json | `site.hero.trust.0` | 유료 제한 없는 일괄 삭제 | 기능 제한 없는 일괄 삭제 | 유료 제한 unnatural; 기능 제한 없는 = not paywall-gated, without implying no limits at all |
| copy/ko.json | `site.features.items.1.text` | 여러 채팅을 선택해 한 번에 삭제하세요. 유료 제한 없이 무료이며, 정확한 개수와 제목을 보여 주는 확인 단계를 거칩니다. | 여러 채팅을 선택해 한 번에 삭제하세요. 유료 플랜 없이 무료로 쓸 수 있으며, 정확한 개수와 제목을 보여 주는 확인 단계를 거칩니다. | 유료 제한 unnatural |
| copy/ko.json | `site.faq.items.10.a.0` | 네. 현재 모든 기능이 무료이며, 삭제하거나 보관할 수 있는 채팅 수에 유료 제한이 없습니다. 매우 큰 작업은 ChatGPT가 속도를 늦출 수 있으며, 이 경우 Chat Cleanup이 기다렸다가 다시 시도하거나, 나중에 이어서 진행할 수 있도록 일시 중지합니다. | 네. 현재 모든 기능이 무료이며, 삭제하거나 보관할 수 있는 채팅 수를 유료 플랜으로 제한하지 않습니다. 매우 큰 작업은 ChatGPT가 속도를 늦출 수 있으며, 이 경우 Chat Cleanup이 기다렸다가 다시 시도하거나, 나중에 이어서 진행할 수 있도록 일시 중지합니다. | 유료 제한 unnatural; rephrased as "not limited behind a paid plan" |

## Traditional Chinese (Taiwan) (`zh-tw`)

### Semantic corrections (5)

| File | Key | Previous | Revised | Reason |
|---|---|---|---|---|
| _locales/zh_TW/messages.json | `archive_body` | 已封存的對話會保留在你的帳戶中，並可從 ChatGPT 設定中還原。 | 已封存的對話會保留在你的帳戶中，之後可在 ChatGPT 設定中取消封存。 | Use the consistent unarchive term 取消封存 instead of 還原 (restore), which can read like recovering deleted data |
| _locales/zh_TW/messages.json | `discard_batch` | 捨棄已儲存的批次 | 捨棄復原紀錄 | Make clear the button only removes the local recovery record, not chats or completed actions |
| copy/zh-tw.json | `site.privacy.safetyPoints[2]` | 中斷的批次會儲存在你的瀏覽器中，你可以選擇繼續或捨棄。 | 中斷的批次會儲存在你的瀏覽器中，你可以繼續執行，或捨棄這筆儲存紀錄。 | Discarding removes only the saved record; "discard the batch" could be read as discarding chats |
| copy/zh-tw.json | `store.description (PRIVACY)` | Chat Cleanup 沒有帳戶、沒有開發者營運的後端 | Chat Cleanup 不需另外註冊帳戶、沒有開發者營運的後端 | Avoid bare "no account"; a signed-in ChatGPT account is required, only no separate Chat Cleanup account |
| copy/zh-tw.json | `store.description (closing)` | Chat Cleanup 完全免費。 | Chat Cleanup 可免費使用。 | "完全免費" (completely free) overstates the source "is free" |

### Stylistic improvements (6)

| File | Key | Previous | Revised | Reason |
|---|---|---|---|---|
| _locales/zh_TW/messages.json | `lock_remove` | 移除你的保護 | 取消你設定的保護 | More natural; clearly the protection the user set (unprotect) |
| _locales/zh_TW/messages.json | `override_manual_other` | {n} 則由你設定 | {n} 則由你設為受保護 | "Set by you" was vague; states that the user marked them protected |
| copy/zh-tw.json | `store.description (ARCHIVE)` | • 像對話紀錄一樣搜尋與篩選封存 | • 像對話紀錄一樣搜尋與篩選已封存的對話 | "封存" as a bare noun is awkward; name the archived chats |
| copy/zh-tw.json | `site.archive.points[1]` | 依標題、日期或專案搜尋與篩選封存。 | 依標題、日期或專案搜尋與篩選已封存的對話。 | "封存" as a bare noun is awkward; name the archived chats |
| copy/zh-tw.json | `site.faq.items[7].q` | 刪除的 ChatGPT 對話可以救回來嗎？ | 已刪除的 ChatGPT 對話可以復原嗎？ | Use the same 復原 term as the delete warning (已刪除的對話無法復原) |
| copy/zh-tw.json | `site.faq.items[7].a[0]` | Chat Cleanup 也無法將它救回 | Chat Cleanup 也無法將它復原 | Consistent 復原 term |

## Follow-up patch (2026-12-07)

All semantic. Account wording, "no paid plan" wording, rate-limit halt message and discard wording made consistent across languages.

| File | Key | Previous | Revised | Reason |
|---|---|---|---|---|
| _locales/de/messages.json | `halt_rate_limit` | ChatGPT hat die Anfragen des Kontos begrenzt, daher wurde der Vorgang gestoppt. Nichts ging verloren – warte ein paar Minuten, öffne dieses Panel erneut und setze fort. | ChatGPT hat die Anfragen des Kontos begrenzt, daher wurde der Vorgang gestoppt. Dein Fortschritt ist gespeichert – warte ein paar Minuten, öffne dieses Panel erneut und setze fort. | Consistent with en/ru: "Your progress is saved" instead of the absolute "nothing was lost" |
| _locales/ja/messages.json | `halt_rate_limit` | ChatGPT がアカウントのリクエストを制限したため、バッチを停止しました。失われたものはありません — 数分待ってから、このパネルを再度開いて再開してください。 | ChatGPT がアカウントのリクエストを制限したため、バッチを停止しました。進行状況は保存されています — 数分待ってから、このパネルを再度開いて再開してください。 | Consistent with en/ru: "Your progress is saved" instead of the absolute "nothing was lost" |
| _locales/ko/messages.json | `halt_rate_limit` | ChatGPT가 계정의 요청을 제한하여 작업이 중지되었습니다. 손실된 내용은 없습니다 — 몇 분 기다린 후 이 패널을 다시 열어 재개하세요. | ChatGPT가 계정의 요청을 제한하여 작업이 중지되었습니다. 진행 상황은 저장되어 있습니다 — 몇 분 기다린 후 이 패널을 다시 열어 재개하세요. | Consistent with en/ru: "Your progress is saved" instead of the absolute "nothing was lost" |
| _locales/zh_TW/messages.json | `halt_rate_limit` | ChatGPT 限制了此帳戶的請求頻率，因此批次已停止。沒有遺失任何進度 — 請等待幾分鐘，重新開啟此面板並繼續。 | ChatGPT 限制了此帳戶的請求頻率，因此批次已停止。進度已儲存 — 請等待幾分鐘，重新開啟此面板並繼續。 | Consistent with en/ru: "Your progress is saved" instead of the absolute "nothing was lost" |
| _locales/de/messages.json | `batch_kept` | Der unvollständige Vorgang wurde behalten. Öffne das Panel erneut, um ihn fortzusetzen, oder verwirf nur seinen gespeicherten Wiederherstellungseintrag. | Der unvollständige Vorgang wurde behalten. Öffne das Panel erneut, um ihn fortzusetzen, oder verwirf nur seinen gespeicherten Eintrag. Dabei werden keine Chats gelöscht und bereits Erledigtes nicht rückgängig gemacht. | Discarding the recovery record deletes no chats and undoes no completed operation — now said explicitly |
| _locales/de/messages.json | `batch_rejected` | Ein gespeicherter Aufräumvorgang konnte nicht überprüft werden und wird nicht fortgesetzt ({reason}). Es wurde nichts geändert. Das Aufräumen funktioniert weiterhin; verwirf den Eintrag, um diesen Hinweis auszublenden. | Ein gespeicherter Aufräumvorgang konnte nicht überprüft werden und wird nicht fortgesetzt ({reason}). Es wurde nichts geändert. Das Aufräumen funktioniert weiterhin; verwirf den Eintrag, um diesen Hinweis auszublenden. Dabei werden keine Chats gelöscht und bereits Erledigtes nicht rückgängig gemacht … | Same as batch_kept |
| _locales/ja/messages.json | `batch_kept` | 未完了のバッチは保持されています。パネルを再度開いて再開するか、ローカルに保存された再開用の記録のみを破棄してください。 | 未完了のバッチは保持されています。パネルを再度開いて再開するか、ローカルに保存された再開用の記録のみを破棄してください（チャットは削除されず、完了済みの操作も元に戻りません）。 | Discarding the recovery record deletes no chats and undoes no completed operation — now said explicitly |
| _locales/ja/messages.json | `batch_rejected` | 保存された整理バッチを検証できなかったため、再開しません（{reason}）。何も変更されていません。整理機能は引き続き使用できます。この表示を消すには記録を破棄してください。 | 保存された整理バッチを検証できなかったため、再開しません（{reason}）。何も変更されていません。整理機能は引き続き使用できます。この表示を消すには記録を破棄してください（チャットは削除されず、完了済みの操作も元に戻りません）。 | Same as batch_kept |
| _locales/zh_TW/messages.json | `batch_kept` | 已保留未完成的批次。重新開啟面板即可繼續，或只捨棄其已儲存的復原紀錄。 | 已保留未完成的批次。重新開啟面板即可繼續，或只捨棄其已儲存的復原紀錄（不會刪除任何對話，也不會撤銷已完成的操作）。 | Discarding the recovery record deletes no chats and undoes no completed operation — now said explicitly |
| _locales/zh_TW/messages.json | `batch_rejected` | 無法驗證已儲存的清理批次，因此不會繼續執行（{reason}）。未做任何變更。清理功能仍可正常使用；捨棄此紀錄即可隱藏這則訊息。 | 無法驗證已儲存的清理批次，因此不會繼續執行（{reason}）。未做任何變更。清理功能仍可正常使用；捨棄此紀錄即可隱藏這則訊息（不會刪除任何對話，也不會撤銷已完成的操作）。 | Same as batch_kept |
| _locales/ko/messages.json | `batch_kept` | 완료되지 않은 작업을 유지했습니다. 패널을 다시 열어 재개하거나, 저장된 복구 정보만 지우세요(채팅에는 영향이 없습니다). | 완료되지 않은 작업을 유지했습니다. 패널을 다시 열어 재개하거나, 저장된 복구 정보만 지우세요(채팅은 삭제되지 않고, 이미 완료된 작업도 취소되지 않습니다). | Discarding the recovery record deletes no chats and undoes no completed operation — now said explicitly |
| _locales/ko/messages.json | `batch_rejected` | 저장된 정리 작업을 확인할 수 없어 재개하지 않습니다({reason}). 변경된 내용은 없습니다. 정리 기능은 계속 사용할 수 있으며, 이 메시지를 숨기려면 복구 정보를 지우세요(채팅은 삭제되지 않습니다). | 저장된 정리 작업을 확인할 수 없어 재개하지 않습니다({reason}). 변경된 내용은 없습니다. 정리 기능은 계속 사용할 수 있으며, 이 메시지를 숨기려면 복구 정보를 지우세요(채팅은 삭제되지 않고, 이미 완료된 작업도 취소되지 않습니다). | Same as batch_kept |
| _locales/ru/messages.json | `batch_rejected` | Сохранённую операцию не удалось проверить, она не будет продолжена ({reason}). Ничего не изменено. Chat Cleanup работает как обычно; чтобы скрыть это сообщение, забудьте сохранённую запись — чаты это не затронет. | Сохранённую операцию не удалось проверить, она не будет продолжена ({reason}). Ничего не изменено. Chat Cleanup работает как обычно; чтобы скрыть это сообщение, забудьте сохранённую запись — чаты и уже выполненные действия это не затронет. | Same as batch_kept |
| copy/de.json | `site.privacy.safetyPoints.2` | Unterbrochene Vorgänge werden in deinem Browser gespeichert – du kannst sie fortsetzen oder verwerfen. | Unterbrochene Vorgänge werden in deinem Browser gespeichert, damit du sie fortsetzen kannst. Verwirfst du den gespeicherten Eintrag, werden keine Chats gelöscht und nichts rückgängig gemacht. | Same as batch_kept, on the website |
| copy/ru.json | `site.privacy.safetyPoints.2` | Прерванные операции сохраняются в браузере: их можно продолжить или забыть. Уже выполненные действия при этом не отменяются. | Прерванные операции сохраняются в браузере: их можно продолжить или забыть. Если забыть запись, чаты не удаляются, а уже выполненные действия не отменяются. | Same as batch_kept, on the website |
| copy/ja.json | `site.privacy.safetyPoints.2` | 中断したバッチはブラウザに保存されるため、再開するか破棄するかを選べます。 | 中断したバッチはブラウザに保存されるため、再開できます。保存された記録を破棄しても、チャットは削除されず、完了済みの操作も元に戻りません。 | Same as batch_kept, on the website |
| copy/ko.json | `site.privacy.safetyPoints.2` | 중단된 작업은 브라우저에 저장되므로 이어서 진행하거나, 저장된 복구 정보만 지울 수 있습니다. | 중단된 작업은 브라우저에 저장되므로 이어서 진행할 수 있습니다. 저장된 복구 정보를 지워도 채팅은 삭제되지 않고, 이미 완료된 작업도 취소되지 않습니다. | Same as batch_kept, on the website |
| copy/zh-tw.json | `site.privacy.safetyPoints.2` | 中斷的批次會儲存在你的瀏覽器中，你可以繼續執行，或捨棄這筆儲存紀錄。 | 中斷的批次會儲存在你的瀏覽器中，你可以繼續執行。捨棄這筆儲存紀錄不會刪除任何對話，也不會撤銷已完成的操作。 | Same as batch_kept, on the website |
| copy/ru.json | `screens.bulk.pill` | Без платных лимитов и регистрации | Без подписки и отдельного аккаунта | ru: "Без регистрации" was misleading (a ChatGPT account is needed) → no separate account; ja/ko: 機能制限なし / 기능 제한 없음 read as "no feature limits" → no paid plan needed |
| copy/ru.json | `store.summary` | Бесплатное массовое удаление и архивация чатов ChatGPT. Поиск, фильтры, управление архивом. Без регистрации и платных лимитов. | Массовое удаление и архивация чатов ChatGPT. Поиск, фильтры, управление архивом. Бесплатно, без отдельного аккаунта. | ru: no separate account instead of "Без регистрации" (owner-supplied text); ko: 기능 제한 → 유료 플랜 |
| copy/ja.json | `screens.bulk.pill` | 無料・機能制限なし・追加アカウント不要 | 無料・有料プラン不要・追加アカウント不要 | ru: "Без регистрации" was misleading (a ChatGPT account is needed) → no separate account; ja/ko: 機能制限なし / 기능 제한 없음 read as "no feature limits" → no paid plan needed |
| copy/ja.json | `site.hero.trust.0` | 一括削除が無料・機能制限なし | 一括削除が無料・有料プラン不要 | ja/ko: "no feature limits" → no paid plan |
| copy/ja.json | `store.description` | ChatGPT のチャットを無料で一括削除・アーカイブ。Chat Cleanup は chatgpt.com にサイドパネルを追加し、多数の会話をまとめて検索、絞り込み、選択して、一度にアーカイブまたは削除できるようにします。アーカイブ済みのチャットのアーカイブ解除や、重要なチャットの保護にも対応しています。  【無料・機能制限なし】 • 現在のすべての機能が無料 • 選択・アーカイブ・削除できるチャットの件数を、有料プランで制限することはありません • 追加のアカウントは不要 ChatGPT 側で、非常に大量の処理が遅くなる場合があります。その場合 Chat Cleanup は待機して再試行 … | ChatGPT のチャットを無料で一括削除・アーカイブ。Chat Cleanup は chatgpt.com にサイドパネルを追加し、多数の会話をまとめて検索、絞り込み、選択して、一度にアーカイブまたは削除できるようにします。アーカイブ済みのチャットのアーカイブ解除や、重要なチャットの保護にも対応しています。  【無料・有料プラン不要】 • 現在のすべての機能が無料 • 選択・アーカイブ・削除できるチャットの件数を、有料プランで制限することはありません • 追加のアカウントは不要 ChatGPT 側で、非常に大量の処理が遅くなる場合があります。その場合 Chat Cleanup は待機して再試 … | ja/ko: section heading "no feature limits" → no paid plan |
| copy/ko.json | `screens.bulk.pill` | 무료 · 기능 제한 없음 · 별도 계정 불필요 | 무료 · 유료 플랜 불필요 · 별도 계정 불필요 | ru: "Без регистрации" was misleading (a ChatGPT account is needed) → no separate account; ja/ko: 機能制限なし / 기능 제한 없음 read as "no feature limits" → no paid plan needed |
| copy/ko.json | `site.hero.trust.0` | 기능 제한 없는 일괄 삭제 | 유료 플랜 없이 일괄 삭제 | ja/ko: "no feature limits" → no paid plan |
| copy/ko.json | `store.summary` | ChatGPT 채팅을 무료로 일괄 삭제하고 보관하세요. 채팅 검색, 필터, 보관 해제 및 관리. 별도 계정 가입이나 기능 제한이 없습니다. | ChatGPT 채팅을 무료로 일괄 삭제하고 보관하세요. 채팅 검색, 필터, 보관 해제 및 관리. 별도 계정이나 유료 플랜이 필요 없습니다. | ru: no separate account instead of "Без регистрации" (owner-supplied text); ko: 기능 제한 → 유료 플랜 |
| copy/ko.json | `store.description` | ChatGPT 채팅을 무료로 일괄 삭제하고 보관하세요. Chat Cleanup은 chatgpt.com에 사이드 패널을 추가합니다. 여러 대화를 한 번에 검색, 필터링, 선택하고, 한 번의 작업으로 보관하거나 삭제하고, 보관된 채팅을 보관 해제하고, 중요한 채팅은 건드리지 않도록 보호할 수 있습니다.  기능 제한 없이 무료 • 현재 모든 기능이 무료입니다 • 선택, 보관, 삭제할 수 있는 채팅 수를 유료 플랜으로 제한하지 않습니다 • 별도 계정이 필요 없습니다 매우 큰 작업은 ChatGPT 자체가 속도를 늦출 수 있습니다. 이 경우  … | ChatGPT 채팅을 무료로 일괄 삭제하고 보관하세요. Chat Cleanup은 chatgpt.com에 사이드 패널을 추가합니다. 여러 대화를 한 번에 검색, 필터링, 선택하고, 한 번의 작업으로 보관하거나 삭제하고, 보관된 채팅을 보관 해제하고, 중요한 채팅은 건드리지 않도록 보호할 수 있습니다.  유료 플랜 없이 무료 • 현재 모든 기능이 무료입니다 • 선택, 보관, 삭제할 수 있는 채팅 수를 유료 플랜으로 제한하지 않습니다 • 별도 계정이 필요 없습니다 매우 큰 작업은 ChatGPT 자체가 속도를 늦출 수 있습니다. 이 경우  … | ja/ko: section heading "no feature limits" → no paid plan |
| copy/de.json | `screens.bulk.headline` | ChatGPT-Chats löschen & archivieren. *Gratis.* | ChatGPT-Chats gesammelt löschen & archivieren. *Gratis.* | de (optional): names the bulk operation ("gesammelt"); fits without layout change |
