import React, { useState, useEffect } from 'react';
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../contexts/AuthContext';
import { Batch } from '../types';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

const PACKAGE_SIZES = ['1lb', '2lb', '5lb', '10lb', 'Sample Cup', 'Custom'];

export default function CreatePackageScreen() {
  const router = useRouter();
  const { sessionToken } = useAuth();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  
  const [readyBatches, setReadyBatches] = useState<Batch[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<string | null>(null);
  const [packageSize, setPackageSize] = useState('1lb');
  const [weight, setWeight] = useState('');
  const [price, setPrice] = useState('');

  useEffect(() => {
    fetchReadyBatches();
  }, [sessionToken]);

  const fetchReadyBatches = async () => {
    if (!sessionToken) return;

    try {
      const response = await fetch(
        `${BACKEND_URL}/api/batches?status=Ready to Package`,
        {
          headers: { Authorization: `Bearer ${sessionToken}` },
        }
      );
      
      if (response.ok) {
        const batches = await response.json();
        setReadyBatches(batches);
        if (batches.length > 0) {
          setSelectedBatch(batches[0].batch_id);
        }
      }
    } catch (error) {
      console.error('Error fetching batches:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!selectedBatch) {
      Alert.alert('Error', 'Please select a batch');
      return;
    }

    if (!weight || parseFloat(weight) <= 0) {
      Alert.alert('Error', 'Please enter a valid weight');
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch(`${BACKEND_URL}/api/packages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          batch_id: selectedBatch,
          package_size: packageSize,
          package_weight_lbs: parseFloat(weight),
          price: price ? parseFloat(price) : null,
        }),
      });

      if (response.ok) {
        Alert.alert('Success', 'Package created successfully!', [
          { text: 'OK', onPress: () => router.back() },
        ]);
      } else {
        Alert.alert('Error', 'Failed to create package. Please try again.');
      }
    } catch (error) {
      console.error('Error creating package:', error);
      Alert.alert('Error', 'An error occurred. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#10B981" />
      </View>
    );
  }

  if (readyBatches.length === 0) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color="#111827" />
          </TouchableOpacity>
          <Text style={styles.title}>Create Package</Text>
          <View style={{ width: 24 }} />
        </View>
        <View style={styles.emptyContainer}>
          <Ionicons name="cube-outline" size={64} color="#D1D5DB" />
          <Text style={styles.emptyText}>No batches ready to package</Text>
          <Text style={styles.emptySubtext}>
            Update batch status to "Ready to Package" first
          </Text>
          <TouchableOpacity
            style={styles.emptyButton}
            onPress={() => router.push('/(tabs)/batches')}
          >
            <Text style={styles.emptyButtonText}>View Batches</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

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
          <Text style={styles.title}>Create Package</Text>
          <View style={{ width: 24 }} />
        </View>

        <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
          {/* Select Batch */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Select Batch</Text>
            <View style={styles.batchList}>
              {readyBatches.map((batch) => (
                <TouchableOpacity
                  key={batch.batch_id}
                  style={[
                    styles.batchOption,
                    selectedBatch === batch.batch_id && styles.batchOptionActive,
                  ]}
                  onPress={() => setSelectedBatch(batch.batch_id)}
                >
                  <View style={styles.batchOptionContent}>
                    <Text
                      style={[
                        styles.batchOptionTitle,
                        selectedBatch === batch.batch_id && styles.batchOptionTitleActive,
                      ]}
                    >
                      {batch.coffee_shop}
                    </Text>
                    <Text
                      style={[
                        styles.batchOptionSubtitle,
                        selectedBatch === batch.batch_id && styles.batchOptionSubtitleActive,
                      ]}
                    >
                      {batch.weight_lbs} lbs • {batch.days_since_pickup} days ago
                    </Text>
                  </View>
                  {selectedBatch === batch.batch_id && (
                    <Ionicons name="checkmark-circle" size={24} color="#fff" />
                  )}
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Package Size */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Package Size</Text>
            <View style={styles.optionGroup}>
              {PACKAGE_SIZES.map((size) => (
                <TouchableOpacity
                  key={size}
                  style={[
                    styles.optionButton,
                    packageSize === size && styles.optionButtonActive,
                  ]}
                  onPress={() => setPackageSize(size)}
                >
                  <Text
                    style={[
                      styles.optionText,
                      packageSize === size && styles.optionTextActive,
                    ]}
                  >
                    {size}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Weight */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Package Weight (lbs)</Text>
            <TextInput
              style={styles.input}
              value={weight}
              onChangeText={setWeight}
              placeholder="Enter weight in pounds"
              placeholderTextColor="#9CA3AF"
              keyboardType="decimal-pad"
            />
          </View>

          {/* Price (Optional) */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>Price (Optional)</Text>
            <View style={styles.priceInputContainer}>
              <Text style={styles.priceSymbol}>$</Text>
              <TextInput
                style={[styles.input, styles.priceInput]}
                value={price}
                onChangeText={setPrice}
                placeholder="0.00"
                placeholderTextColor="#9CA3AF"
                keyboardType="decimal-pad"
              />
            </View>
          </View>

          {/* Submit Button */}
          <TouchableOpacity
            style={[styles.submitButton, submitting && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.submitButtonText}>Create Package</Text>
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#6B7280',
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#9CA3AF',
    marginTop: 8,
    textAlign: 'center',
  },
  emptyButton: {
    backgroundColor: '#10B981',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 24,
  },
  emptyButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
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
  batchList: {
    gap: 12,
  },
  batchOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#E5E7EB',
  },
  batchOptionActive: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  batchOptionContent: {
    flex: 1,
  },
  batchOptionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  batchOptionTitleActive: {
    color: '#fff',
  },
  batchOptionSubtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 4,
  },
  batchOptionSubtitleActive: {
    color: '#E5E7EB',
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
  input: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    fontSize: 16,
    color: '#111827',
  },
  priceInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingLeft: 16,
  },
  priceSymbol: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
    marginRight: 8,
  },
  priceInput: {
    flex: 1,
    borderWidth: 0,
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