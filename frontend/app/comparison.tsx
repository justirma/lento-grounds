import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../contexts/AuthContext';
import { ComparisonStats } from '../types';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

const COFFEE_SHOPS = ['All', 'Summit Coffee', "Kaldi's Coffee"];

export default function ComparisonScreen() {
  const router = useRouter();
  const { sessionToken } = useAuth();
  const [loading, setLoading] = useState(true);
  const [selectedShop, setSelectedShop] = useState<string>('All');
  const [stats, setStats] = useState<ComparisonStats | null>(null);

  useEffect(() => {
    fetchComparisonStats();
  }, [sessionToken, selectedShop]);

  const fetchComparisonStats = async () => {
    if (!sessionToken) return;

    try {
      const shopParam = selectedShop === 'All' ? '' : `?coffee_shop=${encodeURIComponent(selectedShop)}`;
      const response = await fetch(
        `${BACKEND_URL}/api/stats/comparison${shopParam}`,
        {
          headers: { Authorization: `Bearer ${sessionToken}` },
        }
      );
      
      if (response.ok) {
        setStats(await response.json());
      }
    } catch (error) {
      console.error('Error fetching stats:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#10B981" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.title}>Batch Comparison</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Filter Tabs */}
        <View style={styles.filterContainer}>
          {COFFEE_SHOPS.map((shop) => (
            <TouchableOpacity
              key={shop}
              style={[
                styles.filterTab,
                selectedShop === shop && styles.filterTabActive,
              ]}
              onPress={() => setSelectedShop(shop)}
            >
              <Text
                style={[
                  styles.filterText,
                  selectedShop === shop && styles.filterTextActive,
                ]}
              >
                {shop}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {stats && stats.total_batches > 0 ? (
          <>
            {/* Summary Card */}
            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>{stats.coffee_shop}</Text>
              <Text style={styles.summaryBatches}>
                {stats.total_batches} completed {stats.total_batches === 1 ? 'batch' : 'batches'}
              </Text>
            </View>

            {/* Stats Grid */}
            <View style={styles.statsGrid}>
              <View style={[styles.statCard, { backgroundColor: '#EFF6FF' }]}>
                <Ionicons name="trending-up" size={32} color="#3B82F6" />
                <Text style={styles.statValue}>{stats.average_yield_rate.toFixed(1)}%</Text>
                <Text style={styles.statLabel}>Avg Yield Rate</Text>
                <Text style={styles.statDescription}>
                  How much compost produced from grounds
                </Text>
              </View>

              <View style={[styles.statCard, { backgroundColor: '#F0FDF4' }]}>
                <Ionicons name="calendar" size={32} color="#10B981" />
                <Text style={styles.statValue}>{stats.average_days_to_package.toFixed(0)}</Text>
                <Text style={styles.statLabel}>Avg Days to Package</Text>
                <Text style={styles.statDescription}>
                  Time from pickup to packaging
                </Text>
              </View>
            </View>

            {/* Quality Distribution */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Quality Distribution</Text>
              <View style={styles.qualityCard}>
                {Object.entries(stats.quality_distribution).length > 0 ? (
                  Object.entries(stats.quality_distribution)
                    .sort((a, b) => b[1] - a[1])
                    .map(([quality, count]) => {
                      const percentage = ((count / stats.total_batches) * 100).toFixed(0);
                      return (
                        <View key={quality} style={styles.qualityItem}>
                          <View style={styles.qualityHeader}>
                            <Text style={styles.qualityName}>{quality}</Text>
                            <Text style={styles.qualityCount}>
                              {count} ({percentage}%)
                            </Text>
                          </View>
                          <View style={styles.qualityBar}>
                            <View
                              style={[
                                styles.qualityBarFill,
                                { width: `${percentage}%` },
                              ]}
                            />
                          </View>
                        </View>
                      );
                    })
                ) : (
                  <Text style={styles.noDataText}>No quality data available</Text>
                )}
              </View>
            </View>

            {/* Insights */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Insights</Text>
              <View style={styles.insightsCard}>
                {stats.average_yield_rate > 50 && (
                  <View style={styles.insightItem}>
                    <Ionicons name="checkmark-circle" size={24} color="#10B981" />
                    <Text style={styles.insightText}>
                      Great yield rate! More than half of your grounds are turning into usable compost.
                    </Text>
                  </View>
                )}
                {stats.average_days_to_package < 21 && (
                  <View style={styles.insightItem}>
                    <Ionicons name="checkmark-circle" size={24} color="#10B981" />
                    <Text style={styles.insightText}>
                      Efficient turnaround! You're packaging in under 3 weeks on average.
                    </Text>
                  </View>
                )}
                {stats.average_days_to_package > 35 && (
                  <View style={styles.insightItem}>
                    <Ionicons name="information-circle" size={24} color="#F59E0B" />
                    <Text style={styles.insightText}>
                      Consider speeding up the process. Batches are taking over 5 weeks to package.
                    </Text>
                  </View>
                )}
                {Object.entries(stats.quality_distribution).length === 0 && (
                  <View style={styles.insightItem}>
                    <Ionicons name="information-circle" size={24} color="#6B7280" />
                    <Text style={styles.insightText}>
                      Complete more batches to see insights and trends.
                    </Text>
                  </View>
                )}
              </View>
            </View>
          </>
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="analytics-outline" size={64} color="#D1D5DB" />
            <Text style={styles.emptyText}>No completed batches yet</Text>
            <Text style={styles.emptySubtext}>
              {selectedShop === 'All'
                ? 'Complete some batches to see comparison stats'
                : `No completed batches for ${selectedShop}`}
            </Text>
          </View>
        )}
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
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#111827',
  },
  scrollContent: {
    padding: 16,
  },
  filterContainer: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  filterTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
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
  summaryCard: {
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 12,
    marginBottom: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  summaryTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#111827',
  },
  summaryBatches: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 4,
  },
  statsGrid: {
    gap: 16,
    marginBottom: 24,
  },
  statCard: {
    padding: 20,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  statValue: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#111827',
    marginTop: 12,
  },
  statLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginTop: 8,
  },
  statDescription: {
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
  qualityCard: {
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  qualityItem: {
    marginBottom: 16,
  },
  qualityHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  qualityName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  qualityCount: {
    fontSize: 14,
    color: '#6B7280',
  },
  qualityBar: {
    height: 8,
    backgroundColor: '#F3F4F6',
    borderRadius: 4,
    overflow: 'hidden',
  },
  qualityBarFill: {
    height: '100%',
    backgroundColor: '#10B981',
  },
  insightsCard: {
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 12,
    gap: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  insightItem: {
    flexDirection: 'row',
    gap: 12,
  },
  insightText: {
    flex: 1,
    fontSize: 14,
    color: '#111827',
    lineHeight: 20,
  },
  noDataText: {
    fontSize: 14,
    color: '#9CA3AF',
    textAlign: 'center',
    paddingVertical: 20,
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
    marginTop: 8,
    textAlign: 'center',
  },
});