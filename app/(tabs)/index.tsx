import React, { useMemo } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { AlertCircle, Plus, TrendingUp, Package } from "lucide-react-native";

import { useLocalData } from "@/providers/local-data";
import { daysLeftFromYYYYMMDD } from "@/lib/date";

export default function DashboardScreen() {
  const router = useRouter();
  const { ready, items } = useLocalData();

  const activeItems = useMemo(() => items.filter((i) => i.status === "active"), [items]);

  const stats = useMemo(() => {
    const daysLeft = activeItems.map((it) => daysLeftFromYYYYMMDD(it.expirationDate));
    return {
      totalActive: activeItems.length,
      expiringIn7Days: daysLeft.filter((d) => d >= 0 && d <= 7).length,
      expiringIn3Days: daysLeft.filter((d) => d >= 0 && d <= 3).length,
      expiringIn2Days: daysLeft.filter((d) => d >= 0 && d <= 2).length,
    };
  }, [activeItems]);

  const sortedByDays = useMemo(() => {
    const copy = [...activeItems];
    copy.sort((a, b) => {
      const da = daysLeftFromYYYYMMDD(a.expirationDate);
      const db = daysLeftFromYYYYMMDD(b.expirationDate);
      return da - db;
    });
    return copy;
  }, [activeItems]);

  if (!ready) {
    return (
      <View style={styles.loadingContainer} testID="dashboard-loading">
        <Text style={styles.loadingText}>Loading…</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false} testID="dashboard-scroll">
        <View style={styles.header}>
          <Text style={styles.headerTitle}>ExpiryWatch</Text>
          <Text style={styles.headerSubtitle}>Local-first expiry tracking</Text>
        </View>

        <View style={styles.statsGrid}>
          <View style={[styles.statCard, styles.primaryCard]} testID="stat-active">
            <View style={styles.statIconContainer}>
              <Package size={28} color="#ffffff" />
            </View>
            <Text style={styles.statValue}>{stats.totalActive}</Text>
            <Text style={styles.statLabel}>Active Products</Text>
          </View>

          <View style={[styles.statCard, styles.warningCard]} testID="stat-7">
            <View style={styles.statIconContainer}>
              <TrendingUp size={28} color="#ffffff" />
            </View>
            <Text style={styles.statValue}>{stats.expiringIn7Days}</Text>
            <Text style={styles.statLabel}>Expiring in 7 Days</Text>
          </View>

          <View style={[styles.statCard, styles.urgentCard]} testID="stat-3">
            <View style={styles.statIconContainer}>
              <AlertCircle size={28} color="#ffffff" />
            </View>
            <Text style={styles.statValue}>{stats.expiringIn3Days}</Text>
            <Text style={styles.statLabel}>Expiring in 3 Days</Text>
          </View>

          <View style={[styles.statCard, styles.criticalCard]} testID="stat-2">
            <View style={styles.statIconContainer}>
              <AlertCircle size={28} color="#ffffff" />
            </View>
            <Text style={styles.statValue}>{stats.expiringIn2Days}</Text>
            <Text style={styles.statLabel}>Expiring in 2 Days</Text>
          </View>
        </View>

        <View style={styles.actionsSection}>
          <TouchableOpacity style={styles.primaryButton} onPress={() => router.push("/add-product")} testID="cta-add">
            <Plus size={24} color="#ffffff" />
            <Text style={styles.primaryButtonText}>Add New Product</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.secondaryButton} onPress={() => router.push("/(tabs)/items")} testID="cta-items">
            <Package size={20} color="#ff6b6b" />
            <Text style={styles.secondaryButtonText}>View All Items</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.listTitle}>Dashboard</Text>
          <Text style={styles.listSubtitle}>Sorted by days remaining</Text>
        </View>

        {sortedByDays.length === 0 ? (
          <View style={styles.emptyState} testID="dashboard-empty">
            <Text style={styles.emptyTitle}>No products yet</Text>
            <Text style={styles.emptySubtitle}>Add your first product and we’ll start counting down.</Text>
          </View>
        ) : (
          <View style={styles.list} testID="dashboard-list">
            {sortedByDays.map((item) => {
              const daysLeft = daysLeftFromYYYYMMDD(item.expirationDate);
              const urgency = daysLeft <= 2 ? "critical" : daysLeft <= 6 ? "warning" : "ok";
              return (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.card, urgency === "warning" && styles.cardWarning, urgency === "critical" && styles.cardCritical]}
                  onPress={() => router.push(`/item/${item.id}`)}
                  testID={`dashboard-item-${item.id}`}
                >
                  <Image source={{ uri: item.imageUrl }} style={styles.thumb} />
                  <View style={styles.cardBody}>
                    <Text style={styles.name} numberOfLines={1}>{item.productName}</Text>
                    <Text style={styles.meta}>{item.category} • Expires {item.expirationDate}</Text>
                    <View style={styles.badgeRow}>
                      <View style={[styles.badge, urgency === "critical" ? styles.badgeCritical : urgency === "warning" ? styles.badgeWarning : styles.badgeOk]}>
                        <Text style={styles.badgeText}>{daysLeft < 0 ? "Expired" : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`}</Text>
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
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
  loadingText: {
    fontSize: 16,
    color: "#64748b",
    fontWeight: "600" as const,
  },
  scrollView: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 24,
  },
  headerTitle: {
    fontSize: 32,
    fontWeight: "700" as const,
    color: "#1e293b",
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 16,
    color: "#64748b",
  },
  statsGrid: {
    paddingHorizontal: 20,
    gap: 16,
    marginBottom: 32,
  },
  statCard: {
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  primaryCard: {
    backgroundColor: "#3b82f6",
  },
  warningCard: {
    backgroundColor: "#f59e0b",
  },
  urgentCard: {
    backgroundColor: "#f97316",
  },
  criticalCard: {
    backgroundColor: "#ef4444",
  },
  statIconContainer: {
    marginBottom: 12,
  },
  statValue: {
    fontSize: 40,
    fontWeight: "700" as const,
    color: "#ffffff",
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 16,
    color: "#ffffff",
    opacity: 0.9,
  },
  actionsSection: {
    paddingHorizontal: 20,
    gap: 12,
    paddingBottom: 24,
  },
  listHeader: {
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 10,
  },
  listTitle: {
    fontSize: 18,
    fontWeight: "700" as const,
    color: "#0f172a",
  },
  listSubtitle: {
    fontSize: 13,
    color: "#64748b",
    marginTop: 2,
  },
  emptyState: {
    marginHorizontal: 20,
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700" as const,
    color: "#0f172a",
  },
  emptySubtitle: {
    marginTop: 6,
    fontSize: 14,
    color: "#64748b",
    lineHeight: 20,
  },
  list: {
    paddingHorizontal: 20,
    paddingBottom: 28,
    gap: 12,
  },
  card: {
    flexDirection: "row",
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  cardWarning: {
    borderColor: "rgba(245, 158, 11, 0.75)",
  },
  cardCritical: {
    borderColor: "rgba(239, 68, 68, 0.85)",
  },
  thumb: {
    width: 62,
    height: 62,
    borderRadius: 14,
    backgroundColor: "#f1f5f9",
  },
  cardBody: {
    flex: 1,
    marginLeft: 12,
    justifyContent: "center",
  },
  name: {
    fontSize: 16,
    fontWeight: "700" as const,
    color: "#0f172a",
  },
  meta: {
    marginTop: 4,
    fontSize: 13,
    color: "#64748b",
  },
  badgeRow: {
    marginTop: 10,
    flexDirection: "row",
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  badgeOk: {
    backgroundColor: "#10b981",
  },
  badgeWarning: {
    backgroundColor: "#f59e0b",
  },
  badgeCritical: {
    backgroundColor: "#ef4444",
  },
  badgeText: {
    color: "#ffffff",
    fontWeight: "700" as const,
    fontSize: 12,
  },
  primaryButton: {
    backgroundColor: "#ff6b6b",
    borderRadius: 12,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: "#ff6b6b",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryButtonText: {
    fontSize: 18,
    fontWeight: "600" as const,
    color: "#ffffff",
  },
  secondaryButton: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 2,
    borderColor: "#ff6b6b",
  },
  secondaryButtonText: {
    fontSize: 16,
    fontWeight: "600" as const,
    color: "#ff6b6b",
  },
});
