import { Platform } from "react-native";
import * as ImageManipulator from "expo-image-manipulator";

export async function compressToJpegDataUrl(params: {
  uri: string;
  maxWidth: number;
  initialCompress: number;
  maxBytes: number;
}): Promise<{ dataUrl: string; approxBytes: number }> {
  const { uri, maxWidth, initialCompress, maxBytes } = params;

  let compress = initialCompress;
  let width = maxWidth;

  for (let i = 0; i < 6; i++) {
    const res = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width } }],
      { compress, format: ImageManipulator.SaveFormat.JPEG, base64: true }
    );

    const base64 = res.base64 ?? "";
    const dataUrl = `data:image/jpeg;base64,${base64}`;
    const approxBytes = Math.floor((base64.length * 3) / 4);

    console.log("[Image] pass", i, "width", width, "compress", compress, "approxBytes", approxBytes, "platform", Platform.OS);

    if (approxBytes <= maxBytes) {
      return { dataUrl, approxBytes };
    }

    compress = Math.max(0.35, compress - 0.15);
    width = Math.max(512, Math.floor(width * 0.8));
  }

  const res = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: 512 } }],
    { compress: 0.35, format: ImageManipulator.SaveFormat.JPEG, base64: true }
  );
  const base64 = res.base64 ?? "";
  const dataUrl = `data:image/jpeg;base64,${base64}`;
  const approxBytes = Math.floor((base64.length * 3) / 4);
  return { dataUrl, approxBytes };
}
