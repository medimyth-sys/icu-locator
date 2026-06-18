import { useState, useEffect } from 'react';
import Header from './components/Header';
import FilterPanel from './components/FilterPanel';
import HospitalMap from './components/HospitalMap';
import HospitalList from './components/HospitalList';
import { haversine } from './utils/haversine';

export default function App() {
  const [hospitals, setHospitals] = useState([]);
  const [filteredHospitals, setFilteredHospitals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [geocodeProgress, setGeocodeProgress] = useState('');
  const [userLocation, setUserLocation] = useState(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState(null);

  // Filters State
  const [filters, setFilters] = useState({
    area: '',
    budget: '',
    priority: '',
  });

  // ১. প্রাথমিক ডাটা ফেচ
  useEffect(() => {
    async function loadData() {
      try {
        setGeocodeProgress('হাসপাতালের তালিকা লোড হচ্ছে...');
        const res = await fetch('/hospitals.json');
        if (!res.ok) throw new Error('Data fetch failed');
        const rawData = await res.json();



        // Geocoding এর প্রয়োজনীয়তা নেই কারণ hospitals.json-এ এখন সরাসরি lat/lng আছে।
        // তবুও ফেইলসেফ হিসেবে ডিফেন্সিভ কোঅর্ডিনেট সেট করা হলো
        const processedData = rawData.map((h) => {
          let lat = parseFloat(h.lat);
          let lng = parseFloat(h.lng);
          
          if (isNaN(lat) || isNaN(lng)) {
            // ঢাকা সেন্টারকে বেস ধরে সামান্য অফসেট সহ ডিফল্ট লোকেশন সেট করা হলো
            const offsetLat = (Math.random() - 0.5) * 0.04;
            const offsetLng = (Math.random() - 0.5) * 0.04;
            lat = 23.8103 + offsetLat;
            lng = 90.4125 + offsetLng;
          }
          
          return {
            ...h,
            lat,
            lng
          };
        });

        setHospitals(processedData);
        setFilteredHospitals(processedData);
      } catch (err) {
        console.error(err);
        setGeocodeProgress('ডাটা লোড করতে সমস্যা হয়েছে। দয়া করে পেজটি রিফ্রেশ করুন।');
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);


  // ২. ব্যবহারকারীর লোকেশন খোঁজা
  const requestLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('আপনার ব্রাউজারটি জিপিএস সাপোর্ট করে না।');
      return;
    }

    setLocating(true);
    setLocationError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setUserLocation(coords);
        setLocating(false);
      },
      (error) => {
        console.error(error);
        let msg = 'লোকেশন পাওয়া যায়নি।';
        if (error.code === 1) msg = 'লোকেশন পারমিশন দেওয়া হয়নি।';
        setLocationError(msg);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // অটো-লোকেশন চেষ্টা (প্রথমবার লোডের সময়)
  useEffect(() => {
    requestLocation();
  }, []);

  const DHAKA_DEFAULT = { lat: 23.8103, lng: 90.4125 };

  // ৩. ফিল্টারিং এবং দূরত্ব অনুযায়ী সর্টিং
  useEffect(() => {
    let result = [...hospitals];

    // এলাকা ও হাসপাতালের নাম দিয়ে ফিল্টার (ম্যানুয়াল কেস-ইনসেনসিটিভ সার্চ)
    if (filters.area) {
      const searchStr = filters.area.toLowerCase().trim();
      result = result.filter((h) => 
        h.area.toLowerCase().includes(searchStr) || 
        h.name.toLowerCase().includes(searchStr)
      );
    }

    // বাজেট ফিল্টার
    if (filters.budget) {
      result = result.filter((h) => h.budget === filters.budget);
    }

    // আইসিইউ প্রাপ্যতা (priority) ফিল্টার
    if (filters.priority) {
      result = result.filter((h) => h.priority === filters.priority);
    }

    // দূরত্ব হিসাব (ব্যবহারকারীর লোকেশন থাকলে সেটি, নতুবা ডিফল্ট ঢাকা সেন্টারের লোকেশন)
    const activeLoc = userLocation || DHAKA_DEFAULT;
    result = result.map((h) => {
      const dist = haversine(activeLoc.lat, activeLoc.lng, h.lat, h.lng);
      return { ...h, distance: dist };
    });
    // দূরত্ব অনুসারে সর্ট (সবচেয়ে কাছের হাসপাতাল সবার আগে)
    result.sort((a, b) => a.distance - b.distance);

    setFilteredHospitals(result);
  }, [filters, hospitals, userLocation]);


  return (
    <div className="min-h-screen bg-emerald-50/20 pb-12">
      <Header />

      <main className="max-w-7xl mx-auto px-4 py-6">
        {/* Geolocation status and request bar */}
        <div className="bg-white border border-emerald-100 rounded-xl shadow-sm p-4 mb-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-2xl">📍</span>
            <div>
              {userLocation ? (
                <p className="text-emerald-800 font-medium">
                  আপনার লোকেশন সফলভাবে সনাক্ত করা হয়েছে। হাসপাতালগুলো দূরত্বের ক্রমানুসারে সাজানো হয়েছে।
                </p>
              ) : locating ? (
                <p className="text-amber-600 font-medium animate-pulse">
                  আপনার বর্তমান অবস্থান খোঁজা হচ্ছে...
                </p>
              ) : locationError ? (
                <p className="text-red-600 font-medium">
                  {locationError} (ম্যাপে ম্যানুয়ালি বা নিচে এলাকা ফিল্টার ব্যবহার করুন)
                </p>
              ) : (
                <p className="text-emerald-800 font-medium">
                  কাছের হাসপাতাল দেখতে আপনার ডিভাইসের জিপিএস চালু করুন।
                </p>
              )}
            </div>
          </div>
          <button
            onClick={requestLocation}
            disabled={locating}
            className="w-full sm:w-auto bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-5 py-2.5 rounded-lg transition-all active:scale-95 disabled:opacity-50 text-sm whitespace-nowrap shadow-sm"
          >
            {locating ? 'খোঁজা হচ্ছে...' : '📍 বর্তমান লোকেশন আপডেট করুন'}
          </button>
        </div>

        {/* Loading details */}
        {loading ? (
          <div className="text-center py-24 bg-white rounded-2xl border border-emerald-100 shadow-sm">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-t-4 border-b-4 border-emerald-700 mb-4"></div>
            <p className="text-emerald-800 font-semibold text-lg">{geocodeProgress}</p>
            <p className="text-emerald-500 text-sm mt-2">প্রথমবার লোড হতে ৩০-৪০ সেকেন্ড লাগতে পারে...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left/Top Content: Search and List */}
            <div className="lg:col-span-1 flex flex-col gap-4">
              <FilterPanel
                filters={filters}
                setFilters={setFilters}
              />
              <div className="max-h-[600px] lg:max-h-[700px] overflow-y-auto pr-1">
                <HospitalList hospitals={filteredHospitals} />
              </div>
            </div>

            {/* Right Content: Interactive Map */}
            <div className="lg:col-span-2">
              <HospitalMap
                hospitals={filteredHospitals}
                userLocation={userLocation}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
