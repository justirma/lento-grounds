import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Alert,
  TextInput,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../contexts/AuthContext';
import { Batch } from '../../types';
import { format } from 'date-fns';
import { pickAndCompressImages } from '../../utils/imageCompression';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

const STATUS_OPTIONS = ['Picked Up', 'Drying', 'Composting', 'Ready to Package', 'Packaged'];
const MATERIAL_OPTIONS = ['Paper Bags', 'Cardboard', 'Leaves', 'Shredded Paper', 'Other'];

const STATUS_COLORS: Record<string, string> = {
  'Picked Up': '#3B82F6',
  'Drying': '#F59E0B',
  'Composting': '#F97316',
  'Ready to Package': '#10B981',
  'Packaged': '#6B7280',
};

export default function BatchDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const { sessionToken } = useAuth();
  const [batch, setBatch] = useState<Batch | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  
  // Modal states
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [showMaterialModal, setShowMaterialModal] = useState(false);
  const [selectedMaterials, setSelectedMaterials] = useState<string[]>([]);
  const [materialOther, setMaterialOther] = useState('');
  const [finalYield, setFinalYield] = useState('');
  const [showYieldModal, setShowYieldModal] = useState(false);

  const fetchBatch = async () => {
    if (!sessionToken) return;

    try {
      const response = await fetch(`${BACKEND_URL}/api/batches/${id}`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      
      if (response.ok) {
        const data = await response.json();
        setBatch(data);
        setSelectedMaterials(data.material_added || []);
        setMaterialOther(data.material_added_other || '');
      }
    } catch (error) {
      console.error('Error fetching batch:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBatch();
  }, [sessionToken, id]);

  const updateBatch = async (updates: Partial<Batch>) => {
    setUpdating(true);
    try {
      const response = await fetch(`${BACKEND_URL}/api/batches/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify(updates),
      });

      if (response.ok) {
        await fetchBatch();
        return true;
      }
      return false;
    } catch (error) {
      console.error('Error updating batch:', error);
      return false;
    } finally {
      setUpdating(false);
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    const updates: any = { status: newStatus };
    
    // Auto-populate dates based on status
    if (newStatus === 'Drying' && !batch?.check_in_date) {
      updates.check_in_date = new Date().toISOString();
    } else if (newStatus === 'Ready to Package' && !batch?.ready_for_compost_date) {
      updates.ready_for_compost_date = new Date().toISOString();
    } else if (newStatus === 'Packaged' && !batch?.packaged_date) {
      updates.packaged_date = new Date().toISOString();
      // Ask for final yield
      setShowStatusModal(false);
      setShowYieldModal(true);
      return;
    }

    const success = await updateBatch(updates);
    if (success) {
      setShowStatusModal(false);
    } else {
      Alert.alert('Error', 'Failed to update status');
    }
  };

  const handleYieldSubmit = async () => {
    if (!finalYield || parseFloat(finalYield) <= 0) {
      Alert.alert('Error', 'Please enter a valid yield weight');
      return;
    }

    const success = await updateBatch({
      status: 'Packaged',
      packaged_date: new Date().toISOString(),
      final_yield_lbs: parseFloat(finalYield),
    });

    if (success) {
      setShowYieldModal(false);
      setFinalYield('');
    } else {
      Alert.alert('Error', 'Failed to update batch');
    }
  };

  const handleMaterialSubmit = async () => {
    const updates: any = {
      material_added: selectedMaterials,
      material_added_date: new Date().toISOString(),
    };

    if (selectedMaterials.includes('Other') && materialOther.trim()) {
      updates.material_added_other = materialOther;
    }

    const success = await updateBatch(updates);
    if (success) {
      setShowMaterialModal(false);
    } else {
      Alert.alert('Error', 'Failed to add materials');
    }
  };

  const handleAddPhotos = async () => {
    const newPhotos = await pickAndCompressImages(2);
    if (newPhotos.length > 0) {
      try {
        const response = await fetch(`${BACKEND_URL}/api/batches/${id}/photos`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionToken}`,
          },
          body: JSON.stringify({ photos: newPhotos }),
        });

        if (response.ok) {
          await fetchBatch();
          Alert.alert('Success', 'Photos added successfully');
        }
      } catch (error) {
        console.error('Error adding photos:', error);
        Alert.alert('Error', 'Failed to add photos');
      }
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete Batch',
      'Are you sure you want to delete this batch? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const response = await fetch(`${BACKEND_URL}/api/batches/${id}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${sessionToken}` },
              });

              if (response.ok) {
                Alert.alert('Success', 'Batch deleted', [
                  { text: 'OK', onPress: () => router.back() },
                ]);
              }
            } catch (error) {
              console.error('Error deleting batch:', error);
              Alert.alert('Error', 'Failed to delete batch');
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#10B981" />
      </View>
    );
  }

  if (!batch) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle" size={64} color="#EF4444" />
          <Text style={styles.errorText}>Batch not found</Text>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Text style={styles.backButtonText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.title}>Batch Details</Text>
        <TouchableOpacity onPress={handleDelete}>
          <Ionicons name="trash" size={24} color="#EF4444" />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        {/* Status Badge */}
        <View style={styles.statusSection}>
          <View style={[styles.statusBadge, { backgroundColor: STATUS_COLORS[batch.status] }]}>
            <Text style={styles.statusText}>{batch.status}</Text>
          </View>
        </View>

        {/* Coffee Shop & Date */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{batch.coffee_shop}</Text>
          <Text style={styles.cardSubtitle}>
            Picked up on {format(new Date(batch.pickup_date), 'MMMM dd, yyyy')}
          </Text>
          <Text style={styles.cardSubtitle}>
            {batch.days_since_pickup} days ago • Picked up by {batch.picked_up_by}
          </Text>
        </View>

        {/* Key Metrics */}
        <View style={styles.metricsCard}>
          <View style={styles.metric}>
            <Ionicons name="scale" size={24} color="#10B981" />
            <Text style={styles.metricValue}>{batch.weight_lbs} lbs</Text>
            <Text style={styles.metricLabel}>Starting Weight</Text>
          </View>
          {batch.final_yield_lbs && (
            <View style={styles.metric}>
              <Ionicons name="checkmark-circle" size={24} color="#10B981" />
              <Text style={styles.metricValue}>{batch.final_yield_lbs} lbs</Text>
              <Text style={styles.metricLabel}>Final Yield</Text>
            </View>
          )}
          {batch.yield_rate && (
            <View style={styles.metric}>
              <Ionicons name="trending-up" size={24} color="#10B981" />
              <Text style={styles.metricValue}>{batch.yield_rate}%</Text>
              <Text style={styles.metricLabel}>Yield Rate</Text>
            </View>
          )}
        </View>

        {/* Timeline */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Timeline</Text>
          
          <View style={styles.timelineItem}>
            <Ionicons name="checkmark-circle" size={24} color="#10B981" />
            <View style={styles.timelineContent}>
              <Text style={styles.timelineTitle}>Picked Up</Text>
              <Text style={styles.timelineDate}>
                {format(new Date(batch.pickup_date), 'MMM dd, yyyy')}
              </Text>
              <Text style={styles.timelineDetail}>
                Quality: {batch.grounds_quality}
              </Text>
            </View>
          </View>

          {batch.check_in_date && (
            <View style={styles.timelineItem}>
              <Ionicons name="checkmark-circle" size={24} color="#10B981" />
              <View style={styles.timelineContent}>
                <Text style={styles.timelineTitle}>Checked In</Text>
                <Text style={styles.timelineDate}>
                  {format(new Date(batch.check_in_date), 'MMM dd, yyyy')}
                </Text>
              </View>
            </View>
          )}

          {batch.material_added && batch.material_added.length > 0 && (
            <View style={styles.timelineItem}>
              <Ionicons name="checkmark-circle" size={24} color="#10B981" />
              <View style={styles.timelineContent}>
                <Text style={styles.timelineTitle}>Materials Added</Text>
                {batch.material_added_date && (
                  <Text style={styles.timelineDate}>
                    {format(new Date(batch.material_added_date), 'MMM dd, yyyy')}
                  </Text>
                )}
                <Text style={styles.timelineDetail}>
                  {batch.material_added.join(', ')}
                  {batch.material_added_other && ` (${batch.material_added_other})`}
                </Text>
              </View>
            </View>
          )}

          {batch.ready_for_compost_date && (
            <View style={styles.timelineItem}>
              <Ionicons name="checkmark-circle" size={24} color="#10B981" />
              <View style={styles.timelineContent}>
                <Text style={styles.timelineTitle}>Ready for Compost</Text>
                <Text style={styles.timelineDate}>
                  {format(new Date(batch.ready_for_compost_date), 'MMM dd, yyyy')}
                </Text>
              </View>
            </View>
          )}

          {batch.packaged_date && (
            <View style={styles.timelineItem}>
              <Ionicons name="checkmark-circle" size={24} color="#10B981" />
              <View style={styles.timelineContent}>
                <Text style={styles.timelineTitle}>Packaged</Text>
                <Text style={styles.timelineDate}>
                  {format(new Date(batch.packaged_date), 'MMM dd, yyyy')}
                </Text>
                {batch.days_to_package && (
                  <Text style={styles.timelineDetail}>
                    Completed in {batch.days_to_package} days
                  </Text>
                )}
              </View>
            </View>
          )}
        </View>

        {/* Photos */}
        {batch.photos && batch.photos.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Photos</Text>
            <View style={styles.photoGrid}>
              {batch.photos.map((photo, index) => (
                <Image key={index} source={{ uri: photo }} style={styles.photo} />
              ))}
            </View>
          </View>
        )}

        {/* Notes */}
        {batch.notes && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Notes</Text>
            <View style={styles.notesCard}>
              <Text style={styles.notesText}>{batch.notes}</Text>
            </View>
          </View>
        )}

        {/* Action Buttons */}
        <View style={styles.actionButtons}>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => setShowStatusModal(true)}
            disabled={updating}
          >
            <Ionicons name="swap-horizontal" size={20} color="#10B981" />
            <Text style={styles.actionButtonText}>Update Status</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => setShowMaterialModal(true)}
            disabled={updating}
          >
            <Ionicons name="add-circle" size={20} color="#10B981" />
            <Text style={styles.actionButtonText}>Add Materials</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionButton}
            onPress={handleAddPhotos}
            disabled={updating}
          >
            <Ionicons name="camera" size={20} color="#10B981" />
            <Text style={styles.actionButtonText}>Add Photos</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Status Modal */}
      <Modal visible={showStatusModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Update Status</Text>
            {STATUS_OPTIONS.map((status) => (
              <TouchableOpacity
                key={status}
                style={[
                  styles.modalOption,
                  batch.status === status && styles.modalOptionActive,
                ]}
                onPress={() => handleStatusChange(status)}
              >
                <Text
                  style={[
                    styles.modalOptionText,
                    batch.status === status && styles.modalOptionTextActive,
                  ]}
                >
                  {status}
                </Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={styles.modalCancelButton}
              onPress={() => setShowStatusModal(false)}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Material Modal */}
      <Modal visible={showMaterialModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Add Materials</Text>
            {MATERIAL_OPTIONS.map((material) => (
              <TouchableOpacity
                key={material}
                style={[
                  styles.modalOption,
                  selectedMaterials.includes(material) && styles.modalOptionActive,
                ]}
                onPress={() => {
                  if (selectedMaterials.includes(material)) {
                    setSelectedMaterials(selectedMaterials.filter((m) => m !== material));
                  } else {
                    setSelectedMaterials([...selectedMaterials, material]);
                  }
                }}
              >
                <Text
                  style={[
                    styles.modalOptionText,
                    selectedMaterials.includes(material) && styles.modalOptionTextActive,
                  ]}
                >
                  {material}
                </Text>
              </TouchableOpacity>
            ))}
            {selectedMaterials.includes('Other') && (
              <TextInput
                style={styles.modalInput}
                value={materialOther}
                onChangeText={setMaterialOther}
                placeholder="Specify other material"
                placeholderTextColor="#9CA3AF"
              />
            )}
            <TouchableOpacity
              style={styles.modalSubmitButton}
              onPress={handleMaterialSubmit}
            >
              <Text style={styles.modalSubmitText}>Add Materials</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.modalCancelButton}
              onPress={() => setShowMaterialModal(false)}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Yield Modal */}
      <Modal visible={showYieldModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Enter Final Yield</Text>
            <Text style={styles.modalSubtitle}>
              How much compost did this batch produce?
            </Text>
            <TextInput
              style={styles.modalInput}
              value={finalYield}
              onChangeText={setFinalYield}
              placeholder="Weight in pounds"
              placeholderTextColor="#9CA3AF"
              keyboardType="decimal-pad"
            />
            <TouchableOpacity
              style={styles.modalSubmitButton}
              onPress={handleYieldSubmit}
            >
              <Text style={styles.modalSubmitText}>Submit</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.modalCancelButton}
              onPress={() => setShowYieldModal(false)}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  errorText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#EF4444',
    marginTop: 16,
    marginBottom: 24,
  },
  backButton: {
    backgroundColor: '#10B981',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  backButtonText: {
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
  statusSection: {
    alignItems: 'center',
    marginBottom: 16,
  },
  statusBadge: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
  },
  statusText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  card: {
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 12,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 8,
  },
  cardSubtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 4,
  },
  metricsCard: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 12,
    marginBottom: 16,
    justifyContent: 'space-around',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  metric: {
    alignItems: 'center',
  },
  metricValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#111827',
    marginTop: 8,
  },
  metricLabel: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
    textAlign: 'center',
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 12,
  },
  timelineItem: {
    flexDirection: 'row',
    marginBottom: 20,
  },
  timelineContent: {
    flex: 1,
    marginLeft: 12,
  },
  timelineTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  timelineDate: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 2,
  },
  timelineDetail: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 4,
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  photo: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    marginBottom: 12,
  },
  notesCard: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  notesText: {
    fontSize: 14,
    color: '#111827',
    lineHeight: 20,
  },
  actionButtons: {
    gap: 12,
    marginBottom: 32,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#10B981',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  actionButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#10B981',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    maxHeight: '80%',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 8,
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 16,
  },
  modalOption: {
    padding: 16,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
    marginBottom: 8,
  },
  modalOptionActive: {
    backgroundColor: '#10B981',
  },
  modalOptionText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#111827',
  },
  modalOptionTextActive: {
    color: '#fff',
  },
  modalInput: {
    backgroundColor: '#F3F4F6',
    padding: 16,
    borderRadius: 8,
    fontSize: 16,
    color: '#111827',
    marginBottom: 16,
  },
  modalSubmitButton: {
    backgroundColor: '#10B981',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 8,
  },
  modalSubmitText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  modalCancelButton: {
    padding: 16,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#6B7280',
  },
});
