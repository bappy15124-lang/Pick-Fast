import React, { useState } from 'react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { Check, Edit2, LocateFixed, MapPin, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  clampString,
  formatCurrency,
  generateSafeId,
  isValidBangladeshPhone,
  normalizeBangladeshPhone,
} from '../../lib/validation';
import { CustomerAddress, ServiceArea } from '../../types/domain';
import { AddressPickerMap } from '../maps/AddressPickerMap';
import { EmptyStateCard, PrimaryButton, SecondaryButton, TextInput } from '../ui/DesignSystem';

interface AddressBookViewProps {
  addresses: CustomerAddress[];
  serviceAreas: ServiceArea[];
}

export function AddressBookView({ addresses, serviceAreas }: AddressBookViewProps) {
  const { user, privateInfo } = useAuth();
  const [showForm, setShowForm] = useState(addresses.length === 0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showMapPicker, setShowMapPicker] = useState(false);

  const [label, setLabel] = useState('Home');
  const [zoneId, setZoneId] = useState<string>(serviceAreas[0]?.id ?? '');
  const [road, setRoad] = useState('');
  const [house, setHouse] = useState('');
  const [landmark, setLandmark] = useState('');
  const [contactPhone, setContactPhone] = useState(privateInfo?.phone ?? '');
  const [formattedAddress, setFormattedAddress] = useState('');
  const [placeId, setPlaceId] = useState<string | undefined>(undefined);
  const [lat, setLat] = useState<number>(serviceAreas[0]?.lat ?? 23.7604);
  const [lng, setLng] = useState<number>(serviceAreas[0]?.lng ?? 88.9476);
  const [instructions, setInstructions] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const selectedZone = serviceAreas.find((z) => z.id === zoneId) || serviceAreas[0] || null;

  const resetForm = () => {
    setEditingId(null);
    setLabel('Home');
    setZoneId(serviceAreas[0]?.id ?? '');
    setRoad('');
    setHouse('');
    setLandmark('');
    setContactPhone(privateInfo?.phone ?? '');
    setFormattedAddress('');
    setPlaceId(undefined);
    setLat(serviceAreas[0]?.lat ?? 23.7604);
    setLng(serviceAreas[0]?.lng ?? 88.9476);
    setInstructions('');
    setShowMapPicker(false);
    setErrorMsg('');
  };

  const startEdit = (addr: CustomerAddress) => {
    setEditingId(addr.id);
    setLabel(addr.label);
    setZoneId(addr.zoneId || serviceAreas[0]?.id || '');
    setRoad(addr.road || '');
    setHouse(addr.house || '');
    setLandmark(addr.landmark || '');
    setContactPhone(addr.contactPhone || privateInfo?.phone || '');
    setFormattedAddress(addr.formattedAddress);
    setPlaceId(addr.placeId);
    setLat(addr.lat);
    setLng(addr.lng);
    setInstructions(addr.instructions || '');
    setShowForm(true);
    setErrorMsg('');
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setErrorMsg('');

    const areaLabel = selectedZone?.name || 'Alamdanga';
    const composedAddress =
      formattedAddress.trim().length >= 3
        ? formattedAddress.trim()
        : [house, road, landmark, areaLabel, 'Alamdanga, Chuadanga'].filter(Boolean).join(', ');

    if (composedAddress.trim().length < 3) {
      setErrorMsg('Please enter your road/house details or pick a location on the map.');
      return;
    }

    if (contactPhone.trim() && !isValidBangladeshPhone(contactPhone)) {
      setErrorMsg('Please enter a valid Bangladesh mobile number (e.g., 01711000000).');
      return;
    }

    setSaving(true);
    const addrId = editingId || generateSafeId('addr');
    const path = `users/${user.uid}/addresses/${addrId}`;
    const existingTarget = editingId ? addresses.find((a) => a.id === editingId) : null;
    const isDefault = existingTarget ? existingTarget.isDefault : addresses.length === 0;

    try {
      const payload: Record<string, unknown> = {
        userId: user.uid,
        label: clampString(label || 'Home', 40),
        formattedAddress: clampString(composedAddress, 300),
        lat: selectedZone && !showMapPicker && !editingId ? selectedZone.lat : lat,
        lng: selectedZone && !showMapPicker && !editingId ? selectedZone.lng : lng,
        isDefault,
        updatedAt: serverTimestamp(),
      };
      if (selectedZone) {
        payload.zoneId = clampString(selectedZone.id, 128);
        payload.areaName = clampString(selectedZone.name, 120);
      }
      if (road.trim()) payload.road = clampString(road, 120);
      if (house.trim()) payload.house = clampString(house, 120);
      if (landmark.trim()) payload.landmark = clampString(landmark, 150);
      if (contactPhone.trim()) {
        payload.contactPhone = clampString(normalizeBangladeshPhone(contactPhone), 32);
      }
      if (instructions.trim()) payload.instructions = clampString(instructions, 250);
      if (placeId) payload.placeId = clampString(placeId, 200);

      if (editingId && existingTarget) {
        await updateDoc(doc(db, 'users', user.uid, 'addresses', addrId), payload);
      } else {
        payload.createdAt = serverTimestamp();
        await setDoc(doc(db, 'users', user.uid, 'addresses', addrId), payload);
      }

      if (isDefault) {
        await updateDoc(doc(db, 'users', user.uid, 'private', 'profile'), {
          defaultAddressId: addrId,
          updatedAt: serverTimestamp(),
        });
      }

      resetForm();
      setShowForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (addressId: string) => {
    if (!user) return;
    try {
      const batch = writeBatch(db);
      for (const addr of addresses) {
        if (addr.id === addressId || addr.isDefault) {
          batch.update(doc(db, 'users', user.uid, 'addresses', addr.id), {
            isDefault: addr.id === addressId,
            updatedAt: serverTimestamp(),
          });
        }
      }
      batch.update(doc(db, 'users', user.uid, 'private', 'profile'), {
        defaultAddressId: addressId,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/addresses`);
    }
  };

  const handleDelete = async (addressId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'addresses', addressId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/addresses/${addressId}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-[#171717]">
            Alamdanga Delivery Addresses
          </h2>
          <p className="text-xs sm:text-sm text-[#777777]">
            Select your Alamdanga Upazila zone for exact zone-based delivery fees (no paid GPS API needed).
          </p>
        </div>
        <PrimaryButton
          onClick={() => {
            if (showForm) {
              resetForm();
              setShowForm(false);
            } else {
              resetForm();
              setShowForm(true);
            }
          }}
          className="min-h-[44px] px-4 text-xs sm:text-sm"
        >
          <Plus className="w-4 h-4" />
          {showForm ? 'Close Form' : 'Add New Address'}
        </PrimaryButton>
      </div>

      {showForm && (
        <form
          onSubmit={(e) => void handleSaveAddress(e)}
          className="bg-white border border-[#F0DCDC] rounded-3xl p-5 sm:p-6 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-display text-base font-bold text-[#171717]">
              {editingId ? 'Edit Delivery Address' : 'New Delivery Address'}
            </h3>
            <button
              type="button"
              onClick={() => setShowMapPicker((v) => !v)}
              className="text-xs font-bold text-[#E9232E] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              {showMapPicker ? 'Hide Map Picker' : 'Optional: Pin on Map'}
            </button>
          </div>

          {/* Alamdanga Service Zone Selector */}
          <div>
            <label className="block text-xs font-bold text-[#171717] mb-1.5">
              Service Zone (Alamdanga Upazila, Chuadanga) *
            </label>
            {serviceAreas.length === 0 ? (
              <div className="bg-[#FFF8F8] border border-[#E9232E]/30 rounded-xl p-3 text-xs text-[#E9232E] flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Service zones are not seeded yet. Ask Admin to publish Alamdanga zones.</span>
              </div>
            ) : (
              <select
                value={zoneId || selectedZone?.id || ''}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setZoneId(nextId);
                  const z = serviceAreas.find((a) => a.id === nextId);
                  if (z) {
                    setLat(z.lat);
                    setLng(z.lng);
                  }
                }}
                className="w-full min-h-[46px] px-3.5 bg-white border border-[#F0DCDC] rounded-xl text-sm text-[#171717]"
              >
                {serviceAreas.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name} ({z.nameBn}) — Delivery {formatCurrency(z.deliveryFee)} · ~{z.estimatedMinutes} min
                  </option>
                ))}
              </select>
            )}
          </div>

          {showMapPicker && (
            <div className="bg-[#FFF8F8] border border-[#F0DCDC] rounded-2xl p-3 space-y-2">
              <p className="text-[11px] text-[#777777]">
                Location Rationale: GPS coordinates help riders locate your doorstep faster; manual entry works fully without GPS permission.
              </p>
              <AddressPickerMap
                initialLat={lat}
                initialLng={lng}
                initialAddress={formattedAddress}
                onLocationSelected={(loc) => {
                  setFormattedAddress(loc.formattedAddress);
                  setLat(loc.lat);
                  setLng(loc.lng);
                  setPlaceId(loc.placeId);
                }}
              />
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {['Home', 'Office', 'Hostel', 'Other'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setLabel(preset)}
                className={`min-h-[38px] px-4 rounded-xl text-xs font-bold border cursor-pointer ${
                  label === preset
                    ? 'bg-[#E9232E] text-white border-[#E9232E]'
                    : 'bg-[#FFF8F8] text-[#171717] border-[#F0DCDC]'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            <TextInput
              label="Road / Para / Mohalla *"
              type="text"
              required
              maxLength={120}
              value={road}
              onChange={(e) => setRoad(e.target.value)}
              placeholder="e.g. Station Road, Ward 04"
            />

            <TextInput
              label="House / Holding / Floor"
              type="text"
              maxLength={120}
              value={house}
              onChange={(e) => setHouse(e.target.value)}
              placeholder="e.g. Holding 24, 2nd Floor"
            />

            <TextInput
              label="Nearest Landmark"
              type="text"
              maxLength={150}
              value={landmark}
              onChange={(e) => setLandmark(e.target.value)}
              placeholder="e.g. Near Alamdanga Govt. College Gate"
            />

            <TextInput
              label="Contact Mobile Number"
              type="tel"
              maxLength={32}
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="01711-000000"
            />

            <div className="sm:col-span-2">
              <TextInput
                label="Full Street Summary (Auto-built if left brief)"
                type="text"
                maxLength={300}
                value={formattedAddress}
                onChange={(e) => setFormattedAddress(e.target.value)}
                placeholder="Optional full address line or map text"
              />
            </div>

            <div className="sm:col-span-2">
              <TextInput
                label="Delivery Instructions (Optional)"
                type="text"
                maxLength={250}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Call on arrival, leave at main gate..."
              />
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs text-[#E9232E] bg-[#FFF8F8] border border-[#E9232E]/30 rounded-xl px-3.5 py-2.5">
              {errorMsg}
            </p>
          )}

          <div className="flex flex-wrap gap-2.5">
            <PrimaryButton type="submit" loading={saving}>
              {saving ? 'Saving Address...' : editingId ? 'Update Address' : 'Save Delivery Address'}
            </PrimaryButton>
            {editingId && (
              <SecondaryButton
                onClick={() => {
                  resetForm();
                  setShowForm(false);
                }}
              >
                Cancel
              </SecondaryButton>
            )}
          </div>
        </form>
      )}

      {addresses.length === 0 ? (
        <EmptyStateCard
          icon={<MapPin className="w-6 h-6" />}
          title="No saved delivery addresses yet"
          description="Select an Alamdanga zone and add your road/house details for fast checkout."
        />
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {addresses.map((addr) => {
            const addrZone = serviceAreas.find((z) => z.id === addr.zoneId);
            return (
              <div
                key={addr.id}
                className={`bg-white border rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors ${
                  addr.isDefault ? 'border-[#E9232E] bg-[#FFF8F8]/60' : 'border-[#F0DCDC]'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#E9232E] shrink-0" />
                      <span className="font-display text-sm font-bold text-[#171717]">
                        {addr.label}
                      </span>
                      {addrZone && (
                        <span className="text-[11px] font-semibold text-[#FF8A24]">
                          · {addrZone.name} ({formatCurrency(addrZone.deliveryFee)})
                        </span>
                      )}
                    </div>
                    {addr.isDefault && (
                      <span className="text-xs font-bold text-[#E9232E]">Default</span>
                    )}
                  </div>
                  <p className="text-xs text-[#777777] leading-relaxed">{addr.formattedAddress}</p>
                  {addr.contactPhone && (
                    <p className="text-xs text-[#777777]">Phone: {addr.contactPhone}</p>
                  )}
                  {addr.instructions && (
                    <p className="text-xs text-[#777777]">Note: {addr.instructions}</p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[#F0DCDC]">
                  {!addr.isDefault ? (
                    <button
                      type="button"
                      onClick={() => void handleSetDefault(addr.id)}
                      className="min-h-[36px] px-3 rounded-lg bg-[#FFF8F8] border border-[#F0DCDC] hover:border-[#E9232E] text-xs font-semibold text-[#171717] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5 text-[#E9232E]" />
                      Set Default
                    </button>
                  ) : (
                    <span className="text-xs text-[#16A34A] font-semibold">Active for checkout</span>
                  )}

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEdit(addr)}
                      aria-label="Edit address"
                      className="min-w-[36px] min-h-[36px] rounded-lg text-[#777777] hover:text-[#171717] hover:bg-[#FFF8F8] flex items-center justify-center cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(addr.id)}
                      aria-label="Delete address"
                      className="min-w-[36px] min-h-[36px] rounded-lg text-[#777777] hover:text-[#E9232E] hover:bg-[#FFF8F8] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
