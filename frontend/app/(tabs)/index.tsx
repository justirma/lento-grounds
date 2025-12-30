import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../contexts/AuthContext';
import { Batch, Stats } from '../../types';
import { format } from 'date-fns';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

const STATUS_COLORS: Record<string, string> = {
  'Picked Up': '#3B82F6',
  'Drying': '#F59E0B',
  'Composting': '#F97316',
  'Ready to Package': '#10B981',
  'Packaged': '#6B7280',
};

export default function HomeScreen() {
  const router = useRouter();
  const { sessionToken, user } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [activeBatches, setActiveBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = async () => {
    if (!sessionToken) return;

    try {
      // Fetch stats
      const statsResponse = await fetch(`${BACKEND_URL}/api/stats/overview`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (statsResponse.ok) {
        setStats(await statsResponse.json());
      }

      // Fetch active batches (not packaged)
      const batchesResponse = await fetch(`${BACKEND_URL}/api/batches`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (batchesResponse.ok) {
        const allBatches = await batchesResponse.json();
        setActiveBatches(allBatches.filter((b: Batch) => b.status !== 'Packaged'));
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [sessionToken]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, [sessionToken]);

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
        <View>
          <Text style={styles.greeting}>Hello, {user?.name?.split(' ')[0] || 'there'}!</Text>
          <Text style={styles.subtitle}>Welcome to Lento Tracker</Text>
        </View>
        <TouchableOpacity
          style={styles.quickPickupButton}
          onPress={() => router.push('/new-pickup')}
        >
          <Ionicons name="add-circle" size={48} color="#10B981" />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Stats Cards */}
        <View style={styles.statsGrid}>
          <View style={[styles.statCard, { backgroundColor: '#EFF6FF' }]}>
            <Ionicons name="calendar" size={28} color="#3B82F6" />
            <Text style={styles.statValue}>{stats?.batches_this_month || 0}</Text>
            <Text style={styles.statLabel}>Batches This Month</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: '#F0FDF4' }]}>
            <Ionicons name="scale" size={28} color="#10B981" />
            <Text style={styles.statValue}>{stats?.total_weight_this_month.toFixed(1) || 0}</Text>
            <Text style={styles.statLabel}>lbs Collected</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: '#FEF3C7' }]}>
            <Ionicons name="cube" size={28} color="#F59E0B" />
            <Text style={styles.statValue}>{stats?.ready_to_package || 0}</Text>
            <Text style={styles.statLabel}>Ready to Package</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: '#F3E8FF' }]}>
            <Ionicons name="checkmark-circle" size={28} color="#8B5CF6" />
            <Text style={styles.statValue}>{stats?.available_packages || 0}</Text>
            <Text style={styles.statLabel}>Available Packages</Text>
          </View>
        </View>

        {/* Active Batches */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Active Batches</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/batches')}>
              <Text style={styles.seeAll}>See All</Text>
            </TouchableOpacity>
          </View>

          {activeBatches.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="leaf-outline" size={64} color="#D1D5DB" />
              <Text style={styles.emptyText}>No active batches</Text>
              <Text style={styles.emptySubtext}>Tap + to log your first pickup</Text>
            </View>
          ) : (
            activeBatches.map((batch) => (
              <TouchableOpacity
                key={batch.batch_id}
                style={styles.batchCard}
                onPress={() => router.push(`/batch/${batch.batch_id}`)}
              >
                <View style={styles.batchHeader}>
                  <View style={styles.batchInfo}>
                    <Text style={styles.batchShop}>{batch.coffee_shop}</Text>
                    <Text style={styles.batchDate}>
                      {format(new Date(batch.pickup_date), 'MMM dd, yyyy')}
                    </Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: STATUS_COLORS[batch.status] }]}>
                    <Text style={styles.statusText}>{batch.status}</Text>
                  </View>
                </View>
                <View style={styles.batchDetails}>
                  <View style={styles.batchDetail}>
                    <Ionicons name="scale-outline" size={16} color="#6B7280" />
                    <Text style={styles.batchDetailText}>{batch.weight_lbs} lbs</Text>
                  </View>
                  <View style={styles.batchDetail}>
                    <Ionicons name="time-outline" size={16} color="#6B7280" />
                    <Text style={styles.batchDetailText}>{batch.days_since_pickup} days ago</Text>
                  </View>
                  <View style={styles.batchDetail}>
                    <Ionicons name="star-outline" size={16} color="#6B7280" />
                    <Text style={styles.batchDetailText}>{batch.grounds_quality}</Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))
          )}
        </View>
      </ScrollView>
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
  greeting: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#111827',
  },
  subtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 2,
  },
  quickPickupButton: {
    padding: 4,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
  },
  statCard: {
    flex: 1,
    minWidth: '45%',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#111827',
    marginTop: 8,
  },
  statLabel: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
    textAlign: 'center',
  },
  section: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#111827',
  },
  seeAll: {
    fontSize: 14,
    color: '#10B981',
    fontWeight: '600',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 48,
    backgroundColor: '#fff',
    borderRadius: 12,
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
});