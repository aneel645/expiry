import React, { useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Database, Download, Upload, Bell, CheckCircle2 } from "lucide-react-native";
import { useMutation } from "@tanstack/react-query";

import { useLocalData } from "@/providers/local-data";

export default function SettingsScreen() {
  const { ready, settings, setNotificationsEnabled, exportJson, importJson } = useLocalData();

  const [importText, setImportText] = useState<string>("");
  const [exportText, setExportText] = useState<string>("");
  const [notifStatus, setNotifStatus] = useState<string>("");

  const importInputRef = useRef<TextInput | null>(null);

  const canUseWebNotifications = useMemo(() => {
    return Platform.OS === "web" && typeof Notification !== "undefined";
  }, []);

  const exportMutation = useMutation({
    mutationFn: async () => {
      const txt = await exportJson();
      setExportText(txt);
      return txt;
    },
  });

  const importMutation = useMutation({
    mutationFn: async () => {
      if (!importText.trim()) throw new Error("Paste JSON to import");
      await importJson(importText);
    },
  });

  const requestNotifMutation = useMutation({
    mutationFn: async () => {
      if (!canUseWebNotifications) {
        throw new Error("Web notifications are only available in a browser");
      }

      const perm = await Notification.requestPermission();
      console.log("[Settings] Notification permission", perm);
      if (perm !== "granted") {
        throw new Error("Notification permission not granted");
      }

      await setNotificationsEnabled(true);
      return perm;
    },
  });

  const disableNotifMutation = useMutation({
    mutationFn: async () => {
      await setNotificationsEnabled(false);
    },
  });

  if (!ready) {
    return (
      <View style={styles.loadingContainer} testID="settings-loading">
        <ActivityIndicator size="large" color="#ff6b6b" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" testID="settings-scroll">
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Settings</Text>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Bell size={20} color="#ff6b6b" />
            <Text style={styles.sectionTitle}>Local Notifications</Text>
          </View>
          <Text style={styles.sectionDescription}>
            Since this app is local-first, notifications are sent by your browser.
          </Text>

          {!canUseWebNotifications ? (
            <View style={styles.infoCard} testID="settings-notif-unavailable">
              <Text style={styles.infoLabel}>Status</Text>
              <Text style={styles.infoValue}>Not available on this platform</Text>
            </View>
          ) : (
            <View style={styles.notifCard} testID="settings-notif-card">
              <View style={styles.notifRow}>
                <CheckCircle2 size={18} color={settings.notificationsEnabled ? "#10b981" : "#94a3b8"} />
                <Text style={styles.notifTitle}>{settings.notificationsEnabled ? "Enabled" : "Disabled"}</Text>
              </View>
              <Text style={styles.notifSub}>We’ll alert you once when an active item is within 24 hours of expiry.</Text>

              <View style={styles.notifActions}>
                {!settings.notificationsEnabled ? (
                  <TouchableOpacity
                    style={styles.primaryButton}
                    onPress={async () => {
                      setNotifStatus("");
                      try {
                        await requestNotifMutation.mutateAsync();
                        setNotifStatus("Notifications enabled");
                        Alert.alert("Enabled", "You’ll receive alerts for items within 24 hours of expiry.");
                      } catch (e) {
                        setNotifStatus(e instanceof Error ? e.message : "Failed");
                        Alert.alert("Error", e instanceof Error ? e.message : "Failed");
                      }
                    }}
                    disabled={requestNotifMutation.isPending}
                    testID="settings-notif-enable"
                  >
                    {requestNotifMutation.isPending ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <Text style={styles.primaryButtonText}>Enable Notifications</Text>
                    )}
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={styles.secondaryButton}
                    onPress={async () => {
                      setNotifStatus("");
                      try {
                        await disableNotifMutation.mutateAsync();
                        setNotifStatus("Notifications disabled");
                      } catch (e) {
                        setNotifStatus(e instanceof Error ? e.message : "Failed");
                      }
                    }}
                    disabled={disableNotifMutation.isPending}
                    testID="settings-notif-disable"
                  >
                    <Text style={styles.secondaryButtonText}>Disable</Text>
                  </TouchableOpacity>
                )}
              </View>

              {!!notifStatus && <Text style={styles.statusText}>{notifStatus}</Text>}
            </View>
          )}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Database size={20} color="#ff6b6b" />
            <Text style={styles.sectionTitle}>Data Management</Text>
          </View>
          <Text style={styles.sectionDescription}>
            Export / import your local database as JSON. Useful before clearing browser data.
          </Text>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={async () => {
              try {
                await exportMutation.mutateAsync();
              } catch (e) {
                Alert.alert("Error", e instanceof Error ? e.message : "Failed to export");
              }
            }}
            disabled={exportMutation.isPending}
            testID="settings-export"
          >
            {exportMutation.isPending ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <View style={styles.btnRow}>
                <Download size={18} color="#ffffff" />
                <Text style={styles.primaryButtonText}>Export JSON</Text>
              </View>
            )}
          </TouchableOpacity>

          {!!exportText && (
            <View style={styles.textBox} testID="settings-export-box">
              <Text style={styles.textBoxLabel}>Export</Text>
              <TextInput
                style={styles.textArea}
                value={exportText}
                onChangeText={setExportText}
                multiline
                textAlignVertical="top"
                autoCapitalize="none"
                testID="settings-export-text"
              />
            </View>
          )}

          <View style={styles.textBox} testID="settings-import-box">
            <Text style={styles.textBoxLabel}>Import</Text>
            <TextInput
              ref={(r) => {
                importInputRef.current = r;
              }}
              style={styles.textArea}
              value={importText}
              onChangeText={setImportText}
              placeholder="Paste exported JSON here…"
              placeholderTextColor="#94a3b8"
              multiline
              textAlignVertical="top"
              autoCapitalize="none"
              testID="settings-import-text"
            />

            <TouchableOpacity
              style={[styles.secondaryButton, styles.importButton]}
              onPress={async () => {
                try {
                  await importMutation.mutateAsync();
                  setImportText("");
                  Alert.alert("Imported", "Local database restored.");
                } catch (e) {
                  Alert.alert("Error", e instanceof Error ? e.message : "Failed to import");
                }
              }}
              disabled={importMutation.isPending}
              testID="settings-import"
            >
              {importMutation.isPending ? (
                <ActivityIndicator size="small" color="#ff6b6b" />
              ) : (
                <View style={styles.btnRow}>
                  <Upload size={18} color="#ff6b6b" />
                  <Text style={styles.secondaryButtonText}>Import JSON</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>ExpiryWatch</Text>
          <Text style={styles.footerDescription}>Local-first • Offline-friendly</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f8fafc",
  },
  scrollView: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: "700" as const,
    color: "#1e293b",
  },
  section: {
    marginBottom: 32,
    paddingHorizontal: 20,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600" as const,
    color: "#1e293b",
  },
  sectionDescription: {
    fontSize: 14,
    color: "#64748b",
    marginBottom: 16,
  },

  infoCard: {
    backgroundColor: "#ffffff",
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  infoLabel: {
    fontSize: 13,
    color: "#64748b",
    marginBottom: 4,
  },
  infoValue: {
    fontSize: 16,
    fontWeight: "600" as const,
    color: "#1e293b",
  },
  notifCard: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  notifRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  notifTitle: {
    fontSize: 16,
    fontWeight: "800" as const,
    color: "#0f172a",
  },
  notifSub: {
    marginTop: 10,
    fontSize: 13,
    color: "#64748b",
    lineHeight: 18,
  },
  notifActions: {
    marginTop: 14,
    flexDirection: "row",
    gap: 10,
  },
  primaryButton: {
    backgroundColor: "#ff6b6b",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: {
    color: "#ffffff",
    fontWeight: "800" as const,
    fontSize: 14,
  },
  secondaryButton: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "#ff6b6b",
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryButtonText: {
    color: "#ff6b6b",
    fontWeight: "800" as const,
    fontSize: 14,
  },
  statusText: {
    marginTop: 10,
    fontSize: 12,
    color: "#64748b",
    fontWeight: "600" as const,
  },
  btnRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  textBox: {
    marginTop: 12,
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  textBoxLabel: {
    fontSize: 12,
    color: "#64748b",
    fontWeight: "700" as const,
    marginBottom: 8,
  },
  textArea: {
    minHeight: 140,
    maxHeight: 280,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    backgroundColor: "#f8fafc",
    color: "#0f172a",
    fontSize: 12,
  },
  importButton: {
    marginTop: 10,
  },
  footer: {
    paddingHorizontal: 20,
    paddingBottom: 40,
    alignItems: "center",
  },
  footerText: {
    fontSize: 14,
    fontWeight: "600" as const,
    color: "#94a3b8",
    marginBottom: 4,
  },
  footerDescription: {
    fontSize: 12,
    color: "#cbd5e1",
    textAlign: "center",
  },
});
