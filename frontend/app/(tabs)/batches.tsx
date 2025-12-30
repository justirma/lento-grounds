import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../contexts/AuthContext';
import { Batch } from '../../types';
import { format } from 'date-fns';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

const STATUS_COLORS: Record<string, string> = {
  'Picked Up': '#3B82F6',
  'Drying': '#F59E0B',
  'Composting': '#F97316',
  'Ready to Package': '#10B981',
  'Packaged': '#6B7280',
};

export default function BatchesScreen() {
  const router = useRouter();
  const { sessionToken } = useAuth();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<string | null>(null);

  const fetchBatches = async () => {
    if (!sessionToken) return;

    try {
      const url = filter
        ? `${BACKEND_URL}/api/batches?status=${encodeURIComponent(filter)}`
        : `${BACKEND_URL}/api/batches`;
      
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      
      if (response.ok) {
        setBatches(await response.json());
      }
    } catch (error) {
      console.error('Error fetching batches:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchBatches();
  }, [sessionToken, filter]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchBatches();
  }, [sessionToken, filter]);

  const renderBatchCard = ({ item }: { item: Batch }) => (
    <TouchableOpacity
      style={styles.batchCard}
      onPress={() => router.push(`/batch/${item.batch_id}`)}
    >
      <View style={styles.batchHeader}>
        <View style={styles.batchInfo}>
          <Text style={styles.batchShop}>{item.coffee_shop}</Text>
          <Text style={styles.batchDate}>
            {format(new Date(item.pickup_date), 'MMM dd, yyyy')}
          </Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: STATUS_COLORS[item.status] }]}>
          <Text style={styles.statusText}>{item.status}</Text>
        </View>
      </View>
      <View style={styles.batchDetails}>
        <View style={styles.batchDetail}>
          <Ionicons name="scale-outline" size={16} color="#6B7280" />
          <Text style={styles.batchDetailText}>{item.weight_lbs} lbs</Text>
        </View>
        <View style={styles.batchDetail}>
          <Ionicons name="time-outline" size={16} color="#6B7280" />
          <Text style={styles.batchDetailText}>{item.days_since_pickup} days ago</Text>
        </View>
        {item.yield_rate && (
          <View style={styles.batchDetail}>
            <Ionicons name="trending-up-outline" size={16} color="#6B7280" />
            <Text style={styles.batchDetailText}>{item.yield_rate}% yield</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#10B981" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Batches</Text>
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => router.push('/new-pickup')}
        >
          <Ionicons name="add" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* Filter Tabs */}
      <View style={styles.filterContainer}>
        <TouchableOpacity
          style={[styles.filterTab, filter === null && styles.filterTabActive]}
          onPress={() => setFilter(null)}
        >
          <Text style={[styles.filterText, filter === null && styles.filterTextActive]}>All</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterTab, filter === 'Picked Up' && styles.filterTabActive]}
          onPress={() => setFilter('Picked Up')}
        >
          <Text style={[styles.filterText, filter === 'Picked Up' && styles.filterTextActive]}>Picked Up</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterTab, filter === 'Drying' && styles.filterTabActive]}
          onPress={() => setFilter('Drying')}
        >
          <Text style={[styles.filterText, filter === 'Drying' && styles.filterTextActive]}>Drying</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterTab, filter === 'Ready to Package' && styles.filterTabActive]}
          onPress={() => setFilter('Ready to Package')}
        >
          <Text style={[styles.filterText, filter === 'Ready to Package' && styles.filterTextActive]}>Ready</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={batches}
        renderItem={renderBatchCard}
        keyExtractor={(item) => item.batch_id}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="leaf-outline" size={64} color="#D1D5DB" />
            <Text style={styles.emptyText}>No batches found</Text>
            <Text style={styles.emptySubtext}>Start by logging a pickup</Text>
          </View>
        }
      />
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
    fontSize: 24,
    fontWeight: 'bold',
    color: '#111827',
  },
  addButton: {
    backgroundColor: '#10B981',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    gap: 8,
  },
  filterTab: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#F3F4F6',
  },
  filterTabActive: {
    backgroundColor: '#10B981',
  },
  filterText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6B7280',
  },
  filterTextActive: {
    color: '#fff',
  },
  listContent: {
    padding: 16,
  },
  batchCard: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  batchHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  batchInfo: {
    flex: 1,
  },
  batchShop: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
  },
  batchDate: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
  },
  batchDetails: {
    flexDirection: 'row',
    gap: 16,
  },
  batchDetail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  batchDetailText: {
    fontSize: 14,
    color: '#6B7280',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 64,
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
    marginTop: 4,
  },
});