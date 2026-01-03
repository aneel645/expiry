import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams, Stack } from "expo-router";
import { Trash2, Edit2, Save, X } from "lucide-react-native";
import { useMutation } from "@tanstack/react-query";

import { useLocalData, type ItemStatus } from "@/providers/local-data";
import { daysLeftFromYYYYMMDD, isValidYYYYMMDD } from "@/lib/date";

const STATUSES: readonly ItemStatus[] = ["active", "sold", "discarded", "expired"];

export default function ItemDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const { ready, getItemById, updateItem, deleteItem } = useLocalData();

  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [editedName, setEditedName] = useState<string>("");
  const [editedStatus, setEditedStatus] = useState<ItemStatus>("active");

  const item = useMemo(() => (id ? getItemById(id) : undefined), [getItemById, id]);

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!id) throw new Error("Missing item id");
      if (!editedName.trim()) throw new Error("Product name is required");
      await updateItem(id, { productName: editedName.trim(), status: editedStatus });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!id) throw new Error("Missing item id");
      await deleteItem(id);
    },
  });


  const handleDelete = () => {
    Alert.alert("Delete Product", "Are you sure you want to delete this product?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteMutation.mutateAsync();
            Alert.alert("Success", "Product deleted", [{ text: "OK", onPress: () => router.back() }]);
          } catch (error) {
            console.error("[Item] Delete error:", error);
            Alert.alert("Error", error instanceof Error ? error.message : "Failed to delete product");
          }
        },
      },
    ]);
  };

  const handleSave = async () => {
    try {
      await updateMutation.mutateAsync();
      setIsEditing(false);
      Alert.alert("Success", "Product updated");
    } catch (error) {
      console.error("[Item] Update error:", error);
      Alert.alert("Error", error instanceof Error ? error.message : "Failed to update product");
    }
  };

  if (!ready) {
    return (
      <View style={styles.loadingContainer} testID="item-loading">
        <ActivityIndicator size="large" color="#ff6b6b" />
      </View>
    );
  }

  if (!item) {
    return (
      <View style={styles.loadingContainer} testID="item-missing">
        <Text style={styles.errorText}>Product not found</Text>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()} testID="item-back">
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const daysLeft = daysLeftFromYYYYMMDD(item.expirationDate);
  const getStatusColor = (days: number) => {
    if (days < 0) return "#94a3b8";
    if (days <= 2) return "#ef4444";
    if (days <= 3) return "#f97316";
    if (days <= 7) return "#f59e0b";
    return "#10b981";
  };

  return (
    <>
      <Stack.Screen options={{ headerTitle: "Product Details", headerShown: true }} />
      <SafeAreaView style={styles.container} edges={["bottom"]}>
        <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
          <Image source={{ uri: item.imageUrl }} style={styles.image} />

          <View style={styles.content}>
            <View style={[styles.statusBadge, { backgroundColor: getStatusColor(daysLeft) }]}>
              <Text style={styles.statusText}>
                {daysLeft < 0 ? "Expired" : `${daysLeft} day${daysLeft !== 1 ? "s" : ""} left`}
              </Text>
            </View>

            {isEditing ? (
              <View style={styles.editSection}>
                <Text style={styles.label}>Product Name</Text>
                <TextInput
                  style={styles.input}
                  value={editedName}
                  onChangeText={setEditedName}
                  placeholder="Product name"
                  placeholderTextColor="#94a3b8"
                />

                <Text style={styles.label}>Status</Text>
                <View style={styles.statusButtons}>
                  {STATUSES.map((status) => (
                    <TouchableOpacity
                      key={status}
                      style={[
                        styles.statusButton,
                        editedStatus === status && styles.statusButtonActive,
                      ]}
                      onPress={() => setEditedStatus(status)}
                    >
                      <Text
                        style={[
                          styles.statusButtonText,
                          editedStatus === status && styles.statusButtonTextActive,
                        ]}
                      >
                        {status}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : (
              <>
                <Text style={styles.productName}>{item.productName}</Text>
                <Text style={styles.category}>{item.category}</Text>
                {!isValidYYYYMMDD(item.expirationDate) && (
                  <Text style={styles.warningText}>Invalid expiry date in record. Please edit.</Text>
                )}
              </>
            )}

            <View style={styles.infoCard}>
              <Text style={styles.infoLabel}>Expiration Date</Text>
              <Text style={styles.infoValue}>{item.expirationDate}</Text>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoLabel}>Status</Text>
              <Text style={[styles.infoValue, { textTransform: "capitalize" as const }]}>
                {isEditing ? editedStatus : item.status}
              </Text>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoLabel}>Added</Text>
              <Text style={styles.infoValue}>
                {new Date(item.createdAt).toLocaleDateString()}
              </Text>
            </View>

            <View style={styles.actions}>
              {isEditing ? (
                <>
                  <TouchableOpacity
                    style={styles.saveButton}
                    onPress={handleSave}
                    disabled={updateMutation.isPending}
                    testID="item-save"
                  >
                    {updateMutation.isPending ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <>
                        <Save size={20} color="#ffffff" />
                        <Text style={styles.saveButtonText}>Save Changes</Text>
                      </>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.cancelButton}
                    onPress={() => setIsEditing(false)}
                    testID="item-cancel"
                  >
                    <X size={20} color="#64748b" />
                    <Text style={styles.cancelButtonText}>Cancel</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <TouchableOpacity
                    style={styles.editButton}
                    onPress={() => {
                      setEditedName(item.productName);
                      setEditedStatus(item.status);
                      setIsEditing(true);
                    }}
                    testID="item-edit"
                  >
                    <Edit2 size={20} color="#3b82f6" />
                    <Text style={styles.editButtonText}>Edit Product</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.deleteButton}
                    onPress={handleDelete}
                    disabled={deleteMutation.isPending}
                    testID="item-delete"
                  >
                    {deleteMutation.isPending ? (
                      <ActivityIndicator size="small" color="#ef4444" />
                    ) : (
                      <>
                        <Trash2 size={20} color="#ef4444" />
                        <Text style={styles.deleteButtonText}>Delete</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </>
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
  image: {
    width: "100%",
    height: 280,
    backgroundColor: "#f1f5f9",
  },
  content: {
    padding: 20,
  },
  statusBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginBottom: 16,
  },
  statusText: {
    fontSize: 14,
    fontWeight: "700" as const,
    color: "#ffffff",
  },
  productName: {
    fontSize: 28,
    fontWeight: "700" as const,
    color: "#1e293b",
    marginBottom: 8,
  },
  category: {
    fontSize: 18,
    color: "#64748b",
    marginBottom: 10,
  },
  warningText: {
    marginBottom: 16,
    fontSize: 13,
    color: "#b91c1c",
    fontWeight: "700" as const,
  },
  infoCard: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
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
  editSection: {
    marginBottom: 24,
  },
  label: {
    fontSize: 14,
    fontWeight: "600" as const,
    color: "#1e293b",
    marginBottom: 8,
  },
  input: {
    backgroundColor: "#ffffff",
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 16,
    color: "#1e293b",
  },
  statusButtons: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 16,
  },
  statusButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  statusButtonActive: {
    backgroundColor: "#ff6b6b",
    borderColor: "#ff6b6b",
  },
  statusButtonText: {
    fontSize: 14,
    color: "#64748b",
    textTransform: "capitalize" as const,
  },
  statusButtonTextActive: {
    color: "#ffffff",
    fontWeight: "600" as const,
  },
  actions: {
    marginTop: 24,
    gap: 12,
  },
  editButton: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 2,
    borderColor: "#3b82f6",
  },
  editButtonText: {
    fontSize: 16,
    fontWeight: "600" as const,
    color: "#3b82f6",
  },
  deleteButton: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 2,
    borderColor: "#ef4444",
  },
  deleteButtonText: {
    fontSize: 16,
    fontWeight: "600" as const,
    color: "#ef4444",
  },
  saveButton: {
    backgroundColor: "#ff6b6b",
    borderRadius: 12,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: "600" as const,
    color: "#ffffff",
  },
  cancelButton: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: "600" as const,
    color: "#64748b",
  },
  errorText: {
    fontSize: 16,
    color: "#94a3b8",
    marginBottom: 16,
  },
  backButton: {
    backgroundColor: "#ff6b6b",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  backButtonText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600" as const,
  },
});
