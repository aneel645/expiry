import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Image,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Search, Filter, X, Plus } from "lucide-react-native";
import { useRouter } from "expo-router";

import { useLocalData, type ItemStatus } from "@/providers/local-data";
import { EXPIRY_CATEGORIES, type ExpiryCategory } from "@/lib/pollinations";
import { daysLeftFromYYYYMMDD } from "@/lib/date";

const CATEGORIES: readonly ("all" | ExpiryCategory)[] = ["all", ...EXPIRY_CATEGORIES];
const STATUSES: readonly ItemStatus[] = ["active", "sold", "discarded", "expired"];

export default function ItemsScreen() {
  const router = useRouter();
  const { ready, items } = useLocalData();

  const [search, setSearch] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<(typeof CATEGORIES)[number]>("all");
  const [selectedStatus, setSelectedStatus] = useState<ItemStatus>("active");
  const [expiringIn7, setExpiringIn7] = useState<boolean>(false);
  const [showFilters, setShowFilters] = useState<boolean>(false);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();

    const base = items.filter((it) => {
      if (selectedStatus && it.status !== selectedStatus) return false;
      if (selectedCategory !== "all" && it.category !== selectedCategory) return false;
      if (term && !it.productName.toLowerCase().includes(term)) return false;
      if (expiringIn7) {
        const d = daysLeftFromYYYYMMDD(it.expirationDate);
        if (d < 0 || d > 7) return false;
      }
      return true;
    });

    base.sort((a, b) => {
      const da = daysLeftFromYYYYMMDD(a.expirationDate);
      const db = daysLeftFromYYYYMMDD(b.expirationDate);
      return da - db;
    });

    return base;
  }, [expiringIn7, items, search, selectedCategory, selectedStatus]);

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Items</Text>
          <Text style={styles.headerSubtitle}>Sorted by days remaining</Text>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity style={styles.headerIconBtn} onPress={() => router.push("/add-product")} testID="items-add">
            <Plus size={20} color="#ff6b6b" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.headerIconBtn} onPress={() => setShowFilters((v) => !v)} testID="items-filters-toggle">
            <Filter size={20} color="#64748b" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.searchContainer}>
        <Search size={18} color="#94a3b8" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by product name…"
          value={search}
          onChangeText={setSearch}
          placeholderTextColor="#94a3b8"
          testID="items-search"
        />
        {search !== "" && (
          <TouchableOpacity onPress={() => setSearch("")} testID="items-search-clear">
            <X size={18} color="#94a3b8" />
          </TouchableOpacity>
        )}
      </View>

      {showFilters && (
        <View style={styles.filtersContainer} testID="items-filters">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
            {CATEGORIES.map((cat) => (
              <TouchableOpacity
                key={cat}
                style={[styles.filterChip, selectedCategory === cat && styles.filterChipActive]}
                onPress={() => setSelectedCategory(cat)}
                testID={`filter-cat-${cat}`}
              >
                <Text style={[styles.filterChipText, selectedCategory === cat && styles.filterChipTextActive]}>
                  {cat}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
            {STATUSES.map((status) => (
              <TouchableOpacity
                key={status}
                style={[styles.filterChip, selectedStatus === status && styles.filterChipActive]}
                onPress={() => setSelectedStatus(status)}
                testID={`filter-status-${status}`}
              >
                <Text style={[styles.filterChipText, selectedStatus === status && styles.filterChipTextActive]}>
                  {status}
                </Text>
              </TouchableOpacity>
            ))}

            <TouchableOpacity
              style={[styles.filterChip, expiringIn7 && styles.filterChipActive]}
              onPress={() => setExpiringIn7((v) => !v)}
              testID="filter-expiring7"
            >
              <Text style={[styles.filterChipText, expiringIn7 && styles.filterChipTextActive]}>≤ 7 days</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      )}

      {!ready ? (
        <View style={styles.stateContainer} testID="items-loading">
          <Text style={styles.stateText}>Loading…</Text>
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.stateContainer} testID="items-empty">
          <Text style={styles.stateTitle}>No matching items</Text>
          <Text style={styles.stateText}>Try changing filters or add a product.</Text>
          <TouchableOpacity style={styles.addButton} onPress={() => router.push("/add-product")} testID="items-empty-add">
            <Plus size={18} color="#ffffff" />
            <Text style={styles.addButtonText}>Add Product</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false} testID="items-list">
          <View style={styles.itemsList}>
            {filtered.map((item) => {
              const daysLeft = daysLeftFromYYYYMMDD(item.expirationDate);
              const urgency = daysLeft <= 2 ? "critical" : daysLeft <= 6 ? "warning" : "ok";

              return (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.itemCard, urgency === "warning" && styles.itemCardWarning, urgency === "critical" && styles.itemCardCritical]}
                  onPress={() => router.push(`/item/${item.id}`)}
                  testID={`items-item-${item.id}`}
                >
                  <Image source={{ uri: item.imageUrl }} style={styles.itemImage} />
                  <View style={styles.itemInfo}>
                    <Text style={styles.itemName} numberOfLines={1}>{item.productName}</Text>
                    <Text style={styles.itemMeta}>{item.category} • Expires {item.expirationDate}</Text>
                    <View style={[styles.itemStatus, urgency === "critical" ? styles.badgeCritical : urgency === "warning" ? styles.badgeWarning : styles.badgeOk]}>
                      <Text style={styles.itemStatusText}>
                        {daysLeft < 0 ? "Expired" : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: "700" as const,
    color: "#1e293b",
  },
  headerSubtitle: {
    marginTop: 2,
    fontSize: 12,
    color: "#94a3b8",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    justifyContent: "center",
    alignItems: "center",
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ffffff",
    marginHorizontal: 20,
    marginBottom: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: "#1e293b",
  },
  filtersContainer: {
    marginBottom: 16,
  },
  filterRow: {
    paddingHorizontal: 20,
    marginBottom: 8,
  },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginRight: 8,
  },
  filterChipActive: {
    backgroundColor: "#ff6b6b",
    borderColor: "#ff6b6b",
  },
  filterChipText: {
    fontSize: 14,
    color: "#64748b",
    textTransform: "capitalize" as const,
  },
  filterChipTextActive: {
    color: "#ffffff",
    fontWeight: "600" as const,
  },
  stateContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 40,
  },
  stateTitle: {
    fontSize: 18,
    fontWeight: "700" as const,
    color: "#0f172a",
    textAlign: "center" as const,
  },
  stateText: {
    marginTop: 8,
    fontSize: 14,
    color: "#64748b",
    textAlign: "center" as const,
  },
  addButton: {
    marginTop: 14,
    backgroundColor: "#ff6b6b",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  addButtonText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "700" as const,
  },
  scrollView: {
    flex: 1,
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
  itemCardWarning: {
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.65)",
  },
  itemCardCritical: {
    borderWidth: 1,
    borderColor: "rgba(239, 68, 68, 0.85)",
  },
  itemMeta: {
    fontSize: 13,
    color: "#64748b",
    marginTop: 4,
    marginBottom: 10,
  },
  itemsList: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 16,
  },
  itemCard: {
    flexDirection: "row",
    backgroundColor: "#ffffff",
    borderRadius: 12,
    padding: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  itemImage: {
    width: 80,
    height: 80,
    borderRadius: 8,
    backgroundColor: "#f1f5f9",
  },
  itemInfo: {
    flex: 1,
    marginLeft: 12,
    justifyContent: "center",
  },
  itemName: {
    fontSize: 16,
    fontWeight: "600" as const,
    color: "#1e293b",
    marginBottom: 4,
  },

  itemStatus: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  itemStatusText: {
    fontSize: 12,
    fontWeight: "600" as const,
    color: "#ffffff",
  },
});
