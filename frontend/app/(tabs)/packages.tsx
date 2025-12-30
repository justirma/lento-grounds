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
import { Package } from '../../types';
import { format } from 'date-fns';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

const STATUS_COLORS: Record<string, string> = {
  'Available': '#10B981',
  'Sold': '#3B82F6',
  'Used in Experiment': '#8B5CF6',
  'Reserved': '#F59E0B',
};

export default function PackagesScreen() {
  const router = useRouter();
  const { sessionToken } = useAuth();
  const [packages, setPackages] = useState<Package[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAvailableOnly, setShowAvailableOnly] = useState(false);

  const fetchPackages = async () => {
    if (!sessionToken) return;

    try {
      const url = showAvailableOnly
        ? `${BACKEND_URL}/api/packages?status=Available`
        : `${BACKEND_URL}/api/packages`;
      
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      
      if (response.ok) {
        setPackages(await response.json());
      }
    } catch (error) {
      console.error('Error fetching packages:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchPackages();
  }, [sessionToken, showAvailableOnly]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchPackages();
  }, [sessionToken, showAvailableOnly]);

  const renderPackageCard = ({ item }: { item: Package }) => (
    <TouchableOpacity
      style={styles.packageCard}
      onPress={() => router.push(`/package/${item.package_id}`)}
    >
      <View style={styles.packageHeader}>
        <View style={styles.packageInfo}>
          <View style={styles.packageRow}>
            <Ionicons name="cube" size={20} color="#10B981" />
            <Text style={styles.packageSize}>{item.package_size}</Text>
          </View>
          <Text style={styles.packageShop}>{item.coffee_shop}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: STATUS_COLORS[item.status] }]}>
          <Text style={styles.statusText}>{item.status}</Text>
        </View>
      </View>
      <View style={styles.packageDetails}>
        <View style={styles.packageDetail}>
          <Ionicons name="scale-outline" size={16} color="#6B7280" />
          <Text style={styles.packageDetailText}>{item.package_weight_lbs} lbs</Text>
        </View>
        <View style={styles.packageDetail}>
          <Ionicons name="calendar-outline" size={16} color="#6B7280" />
          <Text style={styles.packageDetailText}>
            {format(new Date(item.packaged_date), 'MMM dd, yyyy')}
          </Text>
        </View>
        {item.price && (
          <View style={styles.packageDetail}>
            <Ionicons name="cash-outline" size={16} color="#6B7280" />
            <Text style={styles.packageDetailText}>${item.price.toFixed(2)}</Text>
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
        <Text style={styles.title}>Packages</Text>
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => router.push('/create-package')}
        >
          <Ionicons name="add" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* Filter Toggle */}
      <View style={styles.filterContainer}>
        <TouchableOpacity
          style={[styles.filterButton, !showAvailableOnly && styles.filterButtonActive]}
          onPress={() => setShowAvailableOnly(false)}
        >
          <Text style={[styles.filterText, !showAvailableOnly && styles.filterTextActive]}>All</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterButton, showAvailableOnly && styles.filterButtonActive]}
          onPress={() => setShowAvailableOnly(true)}
        >
          <Text style={[styles.filterText, showAvailableOnly && styles.filterTextActive]}>Available Only</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={packages}
        renderItem={renderPackageCard}
        keyExtractor={(item) => item.package_id}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="cube-outline" size={64} color="#D1D5DB" />
            <Text style={styles.emptyText}>No packages found</Text>
            <Text style={styles.emptySubtext}>Create packages from ready batches</Text>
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
  filterButton: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
  },
  filterButtonActive: {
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
  packageCard: {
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
  packageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  packageInfo: {
    flex: 1,
  },
  packageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  packageSize: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
  },
  packageShop: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 4,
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
  packageDetails: {
    flexDirection: 'row',
    gap: 16,
  },
  packageDetail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  packageDetailText: {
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