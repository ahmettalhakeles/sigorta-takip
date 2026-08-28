# Issue 1: Yerel Sigorta Takip Uygulaması

## Amaç

Tek bilgisayarda, internet ve Telegram gerektirmeden müşterilerin poliçe bitişlerini takip eden masaüstü uygulaması.

## Kabul kriterleri

- Müşteri ve poliçe ekleme, düzenleme, arşivleme.
- Tüm, yaklaşan 7 gün ve geçmiş poliçeler için sekmeli listeler.
- Her listede tüm poliçe alanlarında arama ve müşteri adı, poliçe no, bitiş tarihi ve durum sıralaması.
- Poliçe için “İlgileniyorum”, “Yenile” ve “İptal” akışları.
- SQLite üzerinde kalıcı yerel veri.
- Excel/CSV içe ve dışa aktarma.
- Güvenli veritabanı yedekleme ve geri yükleme.
- Yeni poliçelerde başlangıçtan bir yıl sonrası bitiş tarihinin otomatik hesaplanması.
- Bitişe 7 gün kala tek seferlik uygulama içi ve masaüstü uyarısı.

## Kapsam dışı

Telegram, Railway, bulut senkronizasyonu, çoklu kullanıcı, müşteri portalı ve ödeme/tahsilat takibi.
