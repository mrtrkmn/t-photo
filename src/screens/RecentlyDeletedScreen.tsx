import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  Image,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
} from 'react-native';
import type { TrashedPhoto } from '../types';
import { getTrashedPhotos, restorePhoto, permanentlyDelete } from '../services/TrashManager';
import { requestDeletePermission } from '../services/PermissionManager';

function formatDate(date: Date): string {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const year = date.getFullYear();
  return `${month}/${day}/${year}`;
}

function daysRemainingText(days: number): string {
  if (days <= 0) return 'Expired';
  if (days === 1) return '1 day remaining';
  return `${days} days remaining`;
}

function TrashedPhotoItem({ item, onRestore }: { item: TrashedPhoto; onRestore: (photoId: string) => void }) {
  return (
    <View style={styles.itemContainer} testID={`trashed-photo-${item.photoId}`}>
      <Image
        source={{ uri: item.photoId }}
        style={styles.thumbnail}
        testID={`thumbnail-${item.photoId}`}
        accessibilityLabel={`Trashed photo ${item.photoId}`}
      />
      <View style={styles.itemInfo}>
        <Text style={styles.trashedDate}>
          Trashed on {formatDate(item.trashedAt)}
        </Text>
        <Text
          style={[
            styles.daysRemaining,
            item.daysRemaining <= 0 && styles.expired,
          ]}
        >
          {daysRemainingText(item.daysRemaining)}
        </Text>
      </View>
      <TouchableOpacity
        style={styles.restoreButton}
        onPress={() => onRestore(item.photoId)}
        testID={`restore-button-${item.photoId}`}
        accessibilityLabel={`Restore photo ${item.photoId}`}
        accessibilityRole="button"
      >
        <Text style={styles.restoreButtonText}>Restore</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function RecentlyDeletedScreen() {
  const [photos, setPhotos] = useState<TrashedPhoto[]>([]);
  const [loading, setLoading] = useState(true);

  const loadPhotos = useCallback(async () => {
    setLoading(true);
    try {
      const trashed = await getTrashedPhotos();
      setPhotos(trashed);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPhotos();
  }, [loadPhotos]);

  const handleRestore = useCallback(async (photoId: string) => {
    try {
      await restorePhoto(photoId);
      setPhotos((prev) => prev.filter((p) => p.photoId !== photoId));
    } catch {
      Alert.alert('Restore Failed', 'Could not restore the photo. Please try again.');
    }
  }, []);

  const handleDeleteAll = useCallback(() => {
    if (photos.length === 0) return;

    Alert.alert(
      'Delete All Permanently',
      `Are you sure you want to permanently delete ${photos.length} photo${photos.length === 1 ? '' : 's'}? This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete All',
          style: 'destructive',
          onPress: async () => {
            try {
              const permissionStatus = await requestDeletePermission();
              if (permissionStatus !== 'granted') {
                Alert.alert(
                  'Permission Required',
                  'Write/delete permission is needed to permanently delete photos. Please grant access in your device settings.',
                );
                return;
              }

              const photoIds = photos.map((p) => p.photoId);
              const result = await permanentlyDelete(photoIds);

              if (result.failed.length > 0) {
                // Remove succeeded photos from the list, keep failed ones
                const failedIds = new Set(result.failed.map((f) => f.photoId));
                setPhotos((prev) => prev.filter((p) => failedIds.has(p.photoId)));

                const failedDetails = result.failed
                  .map((f) => `• ${f.photoId}: ${f.error}`)
                  .join('\n');
                Alert.alert(
                  'Partial Deletion',
                  `${result.succeeded.length} photo${result.succeeded.length === 1 ? '' : 's'} deleted. ${result.failed.length} photo${result.failed.length === 1 ? '' : 's'} could not be deleted:\n\n${failedDetails}`,
                );
              } else {
                setPhotos([]);
                Alert.alert('Deleted', 'All photos have been permanently deleted.');
              }
            } catch {
              Alert.alert('Deletion Failed', 'An error occurred while deleting photos. Please try again.');
            }
          },
        },
      ],
    );
  }, [photos]);

  if (loading) {
    return (
      <View style={styles.centered} testID="loading-indicator">
        <ActivityIndicator size="large" color="#666" />
      </View>
    );
  }

  if (photos.length === 0) {
    return (
      <View style={styles.centered} testID="empty-state">
        <Text style={styles.emptyIcon}>🗑️</Text>
        <Text style={styles.emptyTitle}>No Deleted Photos</Text>
        <Text style={styles.emptySubtitle}>
          Photos you swipe left on will appear here.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container} testID="recently-deleted-screen">
      <FlatList
        data={photos}
        keyExtractor={(item) => item.photoId}
        renderItem={({ item }) => <TrashedPhotoItem item={item} onRestore={handleRestore} />}
        contentContainerStyle={styles.listContent}
        testID="trashed-photos-list"
      />
      <TouchableOpacity
        style={styles.deleteAllButton}
        onPress={handleDeleteAll}
        testID="delete-all-button"
        accessibilityLabel="Delete all permanently"
        accessibilityRole="button"
      >
        <Text style={styles.deleteAllButtonText}>Delete All Permanently</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  centered: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  listContent: {
    padding: 12,
  },
  itemContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    marginBottom: 8,
    backgroundColor: '#f9f9f9',
    borderRadius: 10,
  },
  thumbnail: {
    width: 64,
    height: 64,
    borderRadius: 8,
    backgroundColor: '#e0e0e0',
  },
  itemInfo: {
    flex: 1,
    marginLeft: 12,
  },
  trashedDate: {
    fontSize: 15,
    color: '#333',
    marginBottom: 4,
  },
  daysRemaining: {
    fontSize: 13,
    color: '#888',
  },
  expired: {
    color: '#d32f2f',
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 15,
    color: '#888',
    textAlign: 'center',
  },
  restoreButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#4CAF50',
    borderRadius: 6,
    marginLeft: 8,
  },
  restoreButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  deleteAllButton: {
    margin: 12,
    paddingVertical: 14,
    backgroundColor: '#d32f2f',
    borderRadius: 8,
    alignItems: 'center',
  },
  deleteAllButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
