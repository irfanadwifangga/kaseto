package main

import (
	"testing"

	"github.com/irfanadwifangga/kaseto/internal/application"
	"github.com/irfanadwifangga/kaseto/internal/config"
)

// Kunci tanpa nilai bawaan tidak pernah dibaca ulang dari database, jadi
// preferensi UI yang tersimpan akan hilang diam-diam.
func TestSettingDefaultsMemuatPreferensiUI(t *testing.T) {
	defaults := settingDefaults(config.Default())
	for _, key := range []string{
		application.KeyUITheme, application.KeyUILocale, application.KeyUIView,
		application.KeyUIDismissedVersion, application.KeyUISeenVersion,
	} {
		if v, ok := defaults[key]; !ok || v != "" {
			t.Errorf("bawaan %s = %q (ada %v), mau kosong", key, v, ok)
		}
	}
}
