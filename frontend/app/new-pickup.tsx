import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../contexts/AuthContext';
import { pickAndCompressImages, takeCameraPhoto } from '../utils/imageCompression';
import { format } from 'date-fns';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

const COFFEE_SHOPS = ['Summit Coffee', "Kaldi's Coffee"];
const QUALITY_OPTIONS = ['Fresh/Excellent', 'Good', 'Fair', 'Poor/Moldy', 'Contaminated'];

export default function NewPickupScreen() {
  const router = useRouter();
  const { sessionToken } = useAuth();
  const [loading, setLoading] = useState(false);
  
  const [pickupDate, setPickupDate] = useState(new Date());
  const [coffeeShop, setCoffeeShop] = useState(COFFEE_SHOPS[0]);
  const [pickedUpBy, setPickedUpBy] = useState('');
  const [weight, setWeight] = useState('');
  const [quality, setQuality] = useState('Good');
  const [photos, setPhotos] = useState<string[]>([]);
  const [notes, setNotes] = useState('');

  const handlePickImages = async () => {
    const newPhotos = await pickAndCompressImages(2 - photos.length);
    if (newPhotos.length > 0) {
      setPhotos([...photos, ...newPhotos]);
    }
  };

  const handleTakePhoto = async () => {
    const photo = await takeCameraPhoto();
    if (photo && photos.length < 2) {
      setPhotos([...photos, photo]);
    }
  };

  const removePhoto = (index: number) => {
    setPhotos(photos.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (!weight || parseFloat(weight) <= 0) {
      Alert.alert('Error', 'Please enter a valid weight');
      return;
    }

    if (!pickedUpBy.trim()) {
      Alert.alert('Error', 'Please enter who picked up the grounds');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${BACKEND_URL}/api/batches`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          pickup_date: pickupDate.toISOString(),
          coffee_shop: coffeeShop,
          picked_up_by: pickedUpBy,
          weight_lbs: parseFloat(weight),
          grounds_quality: quality,
          photos: photos,
          notes: notes || null,
        }),
      });

      if (response.ok) {
        Alert.alert('Success', 'Pickup logged successfully!', [
          { text: 'OK', onPress: () => router.back() },
        ]);
      } else {
        Alert.alert('Error', 'Failed to log pickup. Please try again.');
      }
    } catch (error) {
      console.error('Error creating batch:', error);
      Alert.alert('Error', 'An error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color="#111827" />
          </TouchableOpacity>
          <Text style={styles.title}>Log Pickup</Text>
          <View style={{ width: 24 }} />
        </View>

        <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
          {/* Date */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Pickup Date</Text>
            <View style={styles.dateDisplay}>
              <Ionicons name="calendar" size={20} color="#10B981" />
              <Text style={styles.dateText}>{format(pickupDate, 'MMMM dd, yyyy')}</Text>
            </View>
          </View>

          {/* Coffee Shop */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Coffee Shop</Text>
            <View style={styles.optionGroup}>
              {COFFEE_SHOPS.map((shop) => (
                <TouchableOpacity
                  key={shop}
                  style={[
                    styles.optionButton,
                    coffeeShop === shop && styles.optionButtonActive,
                  ]}
                  onPress={() => setCoffeeShop(shop)}
                >
                  <Text
                    style={[
                      styles.optionText,
                      coffeeShop === shop && styles.optionTextActive,
                    ]}
                  >
                    {shop}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Picked Up By */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Picked Up By</Text>
            <TextInput
              style={styles.input}
              value={pickedUpBy}
              onChangeText={setPickedUpBy}
              placeholder="Enter your name"
              placeholderTextColor="#9CA3AF"
            />
          </View>

          {/* Weight */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Weight (lbs)</Text>
            <TextInput
              style={styles.input}
              value={weight}
              onChangeText={setWeight}
              placeholder="Enter weight in pounds"
              placeholderTextColor="#9CA3AF"
              keyboardType="decimal-pad"
            />
          </View>

          {/* Quality */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Grounds Quality</Text>
            <View style={styles.optionGroup}>
              {QUALITY_OPTIONS.map((q) => (
                <TouchableOpacity
                  key={q}
                  style={[
                    styles.optionButton,
                    quality === q && styles.optionButtonActive,
                  ]}
                  onPress={() => setQuality(q)}
                >
                  <Text
                    style={[
                      styles.optionText,
                      quality === q && styles.optionTextActive,
                    ]}
                  >
                    {q}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Photos */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Photos (up to 2)</Text>
            <View style={styles.photoContainer}>
              {photos.map((photo, index) => (
                <View key={index} style={styles.photoWrapper}>
                  <Image source={{ uri: photo }} style={styles.photo} />
                  <TouchableOpacity
                    style={styles.removePhotoButton}
                    onPress={() => removePhoto(index)}
                  >
                    <Ionicons name="close-circle" size={24} color="#EF4444" />
                  </TouchableOpacity>
                </View>
              ))}
              {photos.length < 2 && (
                <View style={styles.photoButtons}>
                  <TouchableOpacity style={styles.photoButton} onPress={handleTakePhoto}>
                    <Ionicons name="camera" size={32} color="#10B981" />
                    <Text style={styles.photoButtonText}>Camera</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.photoButton} onPress={handlePickImages}>
                    <Ionicons name="images" size={32} color="#10B981" />
                    <Text style={styles.photoButtonText}>Gallery</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>

          {/* Notes */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Notes (Optional)</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={notes}
              onChangeText={setNotes}
              placeholder="Add any observations or notes"
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={4}
            />
          </View>

          {/* Submit Button */}
          <TouchableOpacity
            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.submitButtonText}>Log Pickup</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#111827',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
  },
  formGroup: {
    marginBottom: 24,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 8,
  },
  dateDisplay: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  dateText: {
    fontSize: 16,
    color: '#111827',
  },
  input: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    fontSize: 16,
    color: '#111827',
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  optionGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  optionButtonActive: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  optionText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#6B7280',
  },
  optionTextActive: {
    color: '#fff',
  },
  photoContainer: {
    gap: 12,
  },
  photoWrapper: {
    position: 'relative',
    width: '100%',
    height: 200,
    borderRadius: 12,
    overflow: 'hidden',
  },
  photo: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  removePhotoButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: '#fff',
    borderRadius: 12,
  },
  photoButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  photoButton: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#10B981',
    borderStyle: 'dashed',
  },
  photoButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#10B981',
    marginTop: 8,
  },
  submitButton: {
    backgroundColor: '#10B981',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 32,
  },
  submitButtonDisabled: {
    opacity: 0.5,
  },
  submitButtonText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
  },
});