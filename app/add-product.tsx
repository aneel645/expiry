import React, { useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  ActivityIndicator,
  Alert,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, Stack } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { Camera, Check, X, Wand2, CalendarClock } from "lucide-react-native";
import { useMutation } from "@tanstack/react-query";

import { useLocalData } from "@/providers/local-data";
import { EXPIRY_CATEGORIES, type ExpiryCategory } from "@/lib/pollinations";
import { compressToJpegDataUrl } from "@/lib/image";
import { extractFromImagePollinations } from "@/lib/pollinations";
import { isValidYYYYMMDD } from "@/lib/date";

export default function AddProductScreen() {
  const router = useRouter();
  const { addItem } = useLocalData();

  const [imageUri, setImageUri] = useState<string>("");
  const [imageDataUrl, setImageDataUrl] = useState<string>("");

  const [productName, setProductName] = useState<string>("");
  const [category, setCategory] = useState<ExpiryCategory>("Other");
  const [expirationDate, setExpirationDate] = useState<string>("");

  const [dateNeedsManual, setDateNeedsManual] = useState<boolean>(false);

  const expiryInputRef = useRef<TextInput | null>(null);

  const canSave = useMemo(() => {
    return !!imageDataUrl && !!productName.trim() && isValidYYYYMMDD(expirationDate);
  }, [expirationDate, imageDataUrl, productName]);

  const compressForAi = async (uri: string) => {
    const { dataUrl, approxBytes } = await compressToJpegDataUrl({
      uri,
      maxWidth: 1200,
      initialCompress: 0.72,
      maxBytes: 1024 * 1024,
    });

    console.log("[AddProduct] compressed bytes", approxBytes);
    return dataUrl;
  };

  const aiMutation = useMutation({
    mutationFn: async (payload: { dataUrl: string }) => {
      return extractFromImagePollinations({ imageDataUrl: payload.dataUrl, model: "openai" });
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!canSave) {
        throw new Error("Please fill all required fields");
      }

      const item = await addItem({
        productName: productName.trim(),
        category,
        expirationDate,
        imageUrl: imageDataUrl,
        status: "active",
      });

      console.log("[AddProduct] saved item", item.id);
      return item;
    },
  });

  const runAiExtraction = async (dataUrl: string) => {
    setDateNeedsManual(false);
    try {
      console.log("[AddProduct] AI extraction start");
      const result = await aiMutation.mutateAsync({ dataUrl });
      console.log("[AddProduct] AI extraction result", result);

      if (result.product_name) setProductName(result.product_name);
      if (result.category) setCategory(result.category);

      if (result.expiry_date) {
        setExpirationDate(result.expiry_date);
      } else {
        setExpirationDate("");
        setDateNeedsManual(true);
      }
    } catch (e) {
      console.error("[AddProduct] AI extraction error", e);
      setDateNeedsManual(true);
      Alert.alert("Info", "Couldn’t extract details reliably. Please enter them manually.");
    }
  };

  const pickImage = async () => {
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (permissionResult.granted === false) {
        Alert.alert("Permission Required", "Media library permission is required to select images");
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 1,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        setImageUri(asset.uri);

        const dataUrl = await compressForAi(asset.uri);
        setImageDataUrl(dataUrl);
        await runAiExtraction(dataUrl);
      }
    } catch (error) {
      console.error("[AddProduct] Pick image error:", error);
      Alert.alert("Error", "Failed to process image. Please try again.");
    }
  };

  const takePhoto = async () => {
    try {
      const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
      if (permissionResult.granted === false) {
        Alert.alert("Permission Required", "Camera permission is required to take photos");
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [4, 3],
        quality: 1,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        setImageUri(asset.uri);

        const dataUrl = await compressForAi(asset.uri);
        setImageDataUrl(dataUrl);
        await runAiExtraction(dataUrl);
      }
    } catch (error) {
      console.error("[AddProduct] Take photo error:", error);
      Alert.alert("Error", "Failed to process photo. Please try again.");
    }
  };

  const saveProduct = async () => {
    if (!canSave) {
      if (!imageDataUrl) {
        Alert.alert("Validation Error", "Product image is required");
        return;
      }
      if (!productName.trim()) {
        Alert.alert("Validation Error", "Product name is required");
        return;
      }
      if (!isValidYYYYMMDD(expirationDate)) {
        Alert.alert("Validation Error", "Expiry date must be a valid YYYY-MM-DD");
        return;
      }
      return;
    }

    try {
      await saveMutation.mutateAsync();
      Alert.alert("Success", "Product saved", [{ text: "OK", onPress: () => router.back() }]);
    } catch (e) {
      console.error("[AddProduct] Save error", e);
      Alert.alert("Error", e instanceof Error ? e.message : "Failed to save");
    }
  };

  return (
    <>
      <Stack.Screen options={{ headerTitle: "Add Product", headerShown: true }} />
      <SafeAreaView style={styles.container} edges={["bottom"]}>
        <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" testID="add-scroll">
          {aiMutation.isPending && (
            <View style={styles.extractingOverlay} testID="add-ai-overlay">
              <ActivityIndicator size="large" color="#ff6b6b" />
              <Text style={styles.extractingText}>Scanning label…</Text>
              <Text style={styles.extractingSubText}>We’ll prefill what we can.</Text>
            </View>
          )}

          <View style={styles.imageSection}>
            {imageUri ? (
              <View style={styles.imagePreviewContainer}>
                <Image source={{ uri: imageUri }} style={styles.imagePreview} />
                <TouchableOpacity style={styles.changeImageButton} onPress={pickImage} testID="add-change-image">
                  <Text style={styles.changeImageText}>Change Image</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.imagePlaceholder} testID="add-image-placeholder">
                <Camera size={48} color="#94a3b8" />
                <Text style={styles.placeholderText}>Add product image</Text>
                <View style={styles.imageButtons}>
                  {Platform.OS !== "web" && (
                    <TouchableOpacity style={styles.imageButton} onPress={takePhoto} testID="add-take-photo">
                      <Camera size={20} color="#ffffff" />
                      <Text style={styles.imageButtonText}>Take Photo</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity style={styles.imageButton} onPress={pickImage} testID="add-pick-image">
                    <Text style={styles.imageButtonText}>Choose Image</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          <View style={styles.formSection}>
            <Text style={styles.label}>Product Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter product name"
              value={productName}
              onChangeText={setProductName}
              placeholderTextColor="#94a3b8"
              testID="add-name"
            />

            <Text style={styles.label}>Category *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryScroll} testID="add-category-scroll">
              {EXPIRY_CATEGORIES.map((cat) => (
                <TouchableOpacity
                  key={cat}
                  style={[styles.categoryChip, category === cat && styles.categoryChipActive]}
                  onPress={() => setCategory(cat)}
                  testID={`add-category-${cat}`}
                >
                  <Text style={[styles.categoryChipText, category === cat && styles.categoryChipTextActive]}>
                    {cat}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.label}>Expiry Date * (YYYY-MM-DD)</Text>
            <TextInput
              ref={(r) => {
                expiryInputRef.current = r;
              }}
              style={[
                styles.input,
                !expirationDate ? styles.inputEmpty : null,
                expirationDate && !isValidYYYYMMDD(expirationDate) ? styles.inputInvalid : null,
              ]}
              placeholder="2026-12-31"
              value={expirationDate}
              onChangeText={(v) => {
                setExpirationDate(v);
                if (isValidYYYYMMDD(v)) setDateNeedsManual(false);
              }}
              placeholderTextColor="#94a3b8"
              autoCapitalize="none"
              keyboardType={Platform.OS === "ios" ? "numbers-and-punctuation" : "default"}
              testID="add-expiry"
            />

            {dateNeedsManual && !isValidYYYYMMDD(expirationDate) && (
              <TouchableOpacity
                style={styles.manualDatePrompt}
                onPress={() => {
                  console.log("[AddProduct] manual date prompt tapped");
                  expiryInputRef.current?.focus();
                }}
                testID="add-manual-date-prompt"
              >
                <CalendarClock size={18} color="#ef4444" />
                <Text style={styles.manualDatePromptText}>We couldn’t detect the date. Tap here to set it manually.</Text>
              </TouchableOpacity>
            )}

            <View style={styles.hintRow}>
              <Wand2 size={16} color="#94a3b8" />
              <Text style={styles.hint}>AI extracted fields are editable. Save is enabled only with a valid date.</Text>
            </View>
          </View>

          <View style={styles.actionsSection}>
            <TouchableOpacity
              style={[styles.saveButton, !canSave && styles.saveButtonDisabled]}
              onPress={saveProduct}
              disabled={!canSave || saveMutation.isPending}
              testID="add-save"
            >
              {saveMutation.isPending ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <>
                  <Check size={20} color="#ffffff" />
                  <Text style={styles.saveButtonText}>Save Product</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity style={styles.cancelButton} onPress={() => router.back()} testID="add-cancel">
              <X size={20} color="#64748b" />
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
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
  scrollView: {
    flex: 1,
  },
  extractingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1000,
    paddingHorizontal: 20,
  },
  extractingText: {
    marginTop: 16,
    fontSize: 16,
    color: "#0f172a",
    fontWeight: "700" as const,
  },
  extractingSubText: {
    marginTop: 6,
    fontSize: 13,
    color: "#64748b",
    fontWeight: "600" as const,
  },
  imageSection: {
    paddingHorizontal: 20,
    paddingTop: 20,
    marginBottom: 24,
  },
  imagePreviewContainer: {
    alignItems: "center",
  },
  imagePreview: {
    width: "100%",
    height: 240,
    borderRadius: 12,
    backgroundColor: "#f1f5f9",
  },
  changeImageButton: {
    marginTop: 12,
    paddingVertical: 8,
  },
  changeImageText: {
    fontSize: 14,
    color: "#ff6b6b",
    fontWeight: "600" as const,
  },
  imagePlaceholder: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#e2e8f0",
    borderStyle: "dashed",
    paddingVertical: 48,
    alignItems: "center",
    gap: 12,
  },
  placeholderText: {
    fontSize: 16,
    color: "#64748b",
  },
  imageButtons: {
    flexDirection: "row",
    gap: 12,
    marginTop: 8,
  },
  imageButton: {
    backgroundColor: "#ff6b6b",
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  imageButtonText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "700" as const,
  },
  formSection: {
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  label: {
    fontSize: 14,
    fontWeight: "700" as const,
    color: "#0f172a",
    marginBottom: 8,
  },
  input: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 16,
    color: "#0f172a",
  },
  inputEmpty: {
    borderColor: "rgba(148, 163, 184, 0.8)",
  },
  inputInvalid: {
    borderColor: "rgba(239, 68, 68, 0.55)",
  },
  categoryScroll: {
    marginBottom: 16,
  },
  categoryChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginRight: 8,
  },
  categoryChipActive: {
    backgroundColor: "#ff6b6b",
    borderColor: "#ff6b6b",
  },
  categoryChipText: {
    fontSize: 14,
    color: "#64748b",
  },
  categoryChipTextActive: {
    color: "#ffffff",
    fontWeight: "700" as const,
  },
  manualDatePrompt: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(239, 68, 68, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(239, 68, 68, 0.22)",
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginTop: -6,
    marginBottom: 16,
  },
  manualDatePromptText: {
    flex: 1,
    fontSize: 13,
    color: "#b91c1c",
    fontWeight: "700" as const,
    lineHeight: 18,
  },
  hintRow: {
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  hint: {
    flex: 1,
    fontSize: 13,
    color: "#94a3b8",
    lineHeight: 18,
  },
  actionsSection: {
    paddingHorizontal: 20,
    paddingBottom: 32,
    gap: 12,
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
  saveButtonDisabled: {
    opacity: 0.55,
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: "700" as const,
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
    fontWeight: "700" as const,
    color: "#64748b",
  },
});
