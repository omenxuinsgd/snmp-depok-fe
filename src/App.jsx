import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Home, Server, Map, LayoutDashboard, Plus, Eye, User, Settings, Table, TrendingUp, Cpu, Zap, Locate, Trash2, Edit, Loader2, MoreVertical, Check, X, Code
} from 'lucide-react'; // Menambahkan Code untuk logic
import { BarChart, LineChart, CartesianGrid, XAxis, YAxis, Tooltip, Legend, Bar, Line, ResponsiveContainer } from 'recharts';

// --- IMPOR BARU UNTUK RESIZABLE WIDGET ---
// Kita akan menggunakan implementasi sederhana dari Resizable untuk menghindari RGL yang kompleks.
// Untuk Resizable, kita akan menggunakan hooks kustom sederhana dan event listener.

// --- KONFIGURASI API MONGODB ---
// Berhubungan dengan Express.js Server (server.js) yang berjalan di port 3001
const API_BASE_URL = 'http://localhost:3001/api'; 
const APP_ID = 'snmp-manager-app'; 

// --- UTILITIES ---

const generateId = () => Math.random().toString(36).substring(2, 9);

// Fungsi utilitas untuk menghasilkan warna hex acak
const getRandomColor = () => {
    const letters = '0123456789ABCDEF';
    let color = '#';
    for (let i = 0; i < 6; i++) {
        color += letters[Math.floor(Math.random() * 16)];
    }
    return color;
};


// Fungsi untuk melakukan Exponential Backoff Retry pada Fetch
const exponentialBackoffFetch = async (url, options = {}, maxRetries = 5) => {
    for (let i = 0; i < maxRetries; i++) {
        try {
            const response = await fetch(url, options);
            if (!response.ok && response.status !== 500) throw new Error(`HTTP error! status: ${response.status}`);
            return response;
        } catch (error) {
            if (i === maxRetries - 1) throw error;
            console.error(`Fetch attempt ${i + 1} failed. Retrying in ${Math.pow(2, i)}s...`);
            await new Promise(resolve => setTimeout(resolve, Math.pow(2, i) * 1000));
        }
    }
};

// FUNGSI: Mengambil data SNMP dari Backend - PERBAIKAN FINAL
const fetchSNMPDataFromBackend = async (host, oid) => {
    const url = `${API_BASE_URL}/snmp/get`;
    
    const payload = {
        ip: host.ip,
        community: host.community,
        oid: oid.oid,
    };

    try {
        const response = await exponentialBackoffFetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Error: ${errorText}`);
        }
        
        const data = await response.json();
        
        // PERBAIKAN FINAL: HANYA "1" yang tetap "1", lainnya jadi "0"
        if (data && data.value !== undefined) {
            const value = data.value;
            
            // Jika value adalah angka 1 atau string "1", return "1"
            if (value === 1 || value === "1") {
                return "1";
            }
            
            // SELAIN ITU SEMUA JADI "0"
            return "0";
        }
        
        return "0"; // Default "0"

    } catch (e) {
        console.error(`Error SNMP untuk ${host.ip}/${oid.oid}:`, e.message);
        return "0"; // Error juga "0"
    }
};

// --- KOMPONEN UI DASAR ---

const Card = ({ children, className = '' }) => (
  // Dihilangkan padding default dari Card. Padding akan diurus oleh komponen anak.
  <div className={`bg-white shadow-xl rounded-xl transition-all duration-300 ${className}`}>
    {children}
  </div>
);

const Button = ({ children, onClick, variant = 'primary', disabled = false, icon: Icon = null, className = '', type = 'button' }) => {
    const baseStyle = 'flex items-center justify-center space-x-2 px-4 py-2 font-semibold rounded-lg transition duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2';
    let variantStyle = '';
    switch (variant) {
        case 'secondary':
            variantStyle = 'bg-gray-100 text-gray-700 hover:bg-gray-200 focus:ring-gray-500';
            break;
        case 'danger':
            variantStyle = 'bg-red-500 text-white hover:bg-red-600 focus:ring-red-500';
            break;
        case 'success':
            variantStyle = 'bg-green-500 text-white hover:bg-green-600 focus:ring-green-500';
            break;
        default:
            variantStyle = 'bg-indigo-600 text-white hover:bg-indigo-700 focus:ring-indigo-500';
    }

    const disabledStyle = disabled ? 'opacity-50 cursor-not-allowed' : '';

    return (
        <button
            className={`${baseStyle} ${variantStyle} ${disabledStyle} ${className}`}
            onClick={onClick}
            disabled={disabled}
            type={type} // Menambahkan type
        >
            {Icon && <Icon className="w-5 h-5" />}
            <span>{children}</span>
        </button>
    );
};

const Input = ({ label, type = 'text', value, onChange, placeholder = '', required = false, className = '' }) => (
    <div className="flex flex-col space-y-1">
        {label && <label className="text-sm font-medium text-gray-700">{label}{required && <span className="text-red-500">*</span>}</label>}
        <input
            type={type}
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            required={required}
            className={`border border-gray-300 rounded-lg p-3 focus:ring-indigo-500 focus:border-indigo-500 transition duration-150 ${className}`}
        />
    </div>
);

// Komponen textarea khusus untuk input code
const CodeInput = ({ label, value, onChange, placeholder = '', required = false, className = '' }) => (
    <div className="flex flex-col space-y-1">
        {label && <label className="text-sm font-medium text-gray-700 flex items-center">{label}{required && <span className="text-red-500">*</span>} <Code className="w-4 h-4 ml-1 text-gray-500" /></label>}
        <textarea
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            required={required}
            rows={8}
            className={`border border-gray-300 rounded-lg p-3 font-mono text-xs bg-gray-50 focus:ring-indigo-500 focus:border-indigo-500 transition duration-150 ${className}`}
        />
        <p className="text-xs text-gray-500 mt-1">
            Gunakan variabel OID yang terikat (c1, c2, ...) yang berisi nilai data mentah (string/numerik) untuk menentukan status.
        </p>
    </div>
);


const Select = ({ label, value, onChange, options, required = false, disabled = false, multiple = false, size = 1 }) => (
    <div className="flex flex-col space-y-1">
        {label && <label className="text-sm font-medium text-gray-700">{label}{required && <span className="text-red-500">*</span>}</label>}
        <select
            value={value}
            onChange={onChange}
            required={required}
            disabled={disabled}
            multiple={multiple} // Diperbarui untuk mengaktifkan multiple select
            size={multiple ? size : 1} // Atur ukuran jika multiple
            className={`border border-gray-300 rounded-lg p-3 focus:ring-indigo-500 focus:border-indigo-500 transition duration-150 bg-white ${disabled ? 'bg-gray-100 text-gray-500' : 'text-gray-900'} ${multiple ? 'min-h-[100px] border-t-4 border-b-4' : ''}`}
        >
            {options.map((option) => (
                <option key={option.value} value={option.value} disabled={option.disabled}>
                    {option.label}
                </option>
            ))}
        </select>
    </div>
);


// Komponen Multi-select (Simulasi: menggunakan Select biasa dengan multiple=true)
const MultiSelect = ({ label, selectedValues, onChange, options, required = false, disabled = false, size = 5 }) => {
    
    const handleChange = (e) => {
        const selected = Array.from(e.target.options)
            .filter(option => option.selected)
            .map(option => option.value);
        onChange(selected);
    };

    return (
        <Select
            label={label}
            value={selectedValues} // value harus berupa array untuk multiple select
            onChange={handleChange}
            options={options}
            required={required}
            disabled={disabled}
            multiple={true} // Selalu true untuk multi-select
            size={size}
        />
    );
};


const Modal = ({ isOpen, onClose, title, children }) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm p-4" onClick={onClose}>
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg md:max-w-xl max-h-[90vh] overflow-y-auto transform transition-all duration-300" onClick={e => e.stopPropagation()}>
                <div className="p-6 border-b border-gray-200 flex justify-between items-center">
                    <h3 className="text-xl font-bold text-gray-800">{title}</h3>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
                        &times;
                    </button>
                </div>
                <div className="p-6">
                    {children}
                </div>
            </div>
        </div>
    );
};


// --- MONGODB API HOOK (Menggunakan fetch ke Express.js) ---

// Fungsi helper untuk melakukan fetch ke API REST lokal
const apiCall = async (method, collectionName, id = '', data = null) => {
    const url = `${API_BASE_URL}/${collectionName}/${id ? id : ''}`;
    
    // Konversi id frontend ke _id backend jika ada
    if (data && data.id) {
        data._id = data.id;
        delete data.id;
    }

    const options = {
        method,
        headers: {
            'Content-Type': 'application/json',
            'X-App-ID': APP_ID, 
        },
        body: data ? JSON.stringify(data) : null,
    };

    try {
        const response = await exponentialBackoffFetch(url, options);
        if (!response.ok && response.status !== 500) throw new Error(`HTTP error! status: ${response.status}`);
        if (response.status === 204) return true; // No Content (Successful Delete)
        
        // Cek jika ada respons JSON yang valid
        const text = await response.text();
        return text ? JSON.parse(text) : {};
        
    } catch (e) {
        // DEBUG: Log error hanya jika fetch gagal total setelah semua retry
        console.error(`API Error (${method} ${collectionName}): Gagal terhubung ke backend.`, e);
        // Mengembalikan struktur error yang konsisten
        return { error: true, message: e.message };
    }
};

const useMongoApi = () => {
    const [isDataReady, setIsDataReady] = useState(false);
    const [hosts, setHosts] = useState([]); 
    const [oids, setOids] = useState([]); 
    const [locations, setLocations] = useState([]);
    const [dashboards, setDashboards] = useState([]);
    
    // Konversi data dari MongoDB format (_id) ke format Frontend (id)
    const normalizeData = (data) => {
        if (!Array.isArray(data)) return data;
        return data.map(item => {
            // Gunakan _id jika ada, jika tidak gunakan id yang sudah ada (untuk kasus tertentu)
            const newItem = { ...item, id: item._id || item.id }; 
            delete newItem._id;
            return newItem;
        });
    };

    // 1. Fetch data master (Hosts, OIDs, Locations, Dashboards)
    const fetchAllData = useCallback(async () => {
        const collections = ['hosts', 'oids', 'locations', 'dashboards'];
        const results = {};
        let success = true;

        for (const name of collections) {
            const data = await apiCall('GET', name);
            if (data && data.error) {
                success = false;
                // Jangan break di sini, log dan lanjutkan untuk melihat seberapa jauh server berhasil
                console.warn(`Gagal mengambil koleksi '${name}'. Server mungkin sedang startup atau offline.`);
                continue; 
            }
            results[name] = normalizeData(data || []);
        }

        if (results.hosts && results.oids && results.locations && results.dashboards) {
            // DEBUG: Konfirmasi data diterima
            console.log("DEBUG: Data diterima. Hosts:", results.hosts.length);
            console.log("DEBUG: Data diterima. OIDs:", results.oids.length);
            
            setHosts(results.hosts);
            setOids(results.oids);
            setLocations(results.locations);
            setDashboards(results.dashboards);
            setIsDataReady(true);
            return true;
        } else {
            // Jika ada kegagalan total, tandai sebagai belum siap
            setIsDataReady(false);
            return false;
        }

    }, []);

    // Initial load Dihapus untuk mencegah refresh yang mengganggu input CRUD.
    // Data Master sekarang hanya diambil saat aplikasi dimuat pertama kali dan saat CRUD selesai.
    useEffect(() => {
        // PERBAIKAN: Tambahkan retry sederhana di sini jika data belum siap
        let interval;
        const checkData = async () => {
            const success = await fetchAllData();
            if (success) {
                clearInterval(interval);
            }
        };
        
        // Coba sekali segera
        checkData(); 
        // Coba lagi setiap 3 detik jika gagal (untuk menunggu server Node.js)
        interval = setInterval(checkData, 3000); 

        return () => clearInterval(interval);

    }, [fetchAllData]);

    // 2. CRUD functions
    const refetchData = fetchAllData; // Ekspos fungsi fetch untuk digunakan manual (misalnya setelah CRUD)
    
    const addDocument = async (collectionName, data) => {
        const result = await apiCall('POST', collectionName, '', data);
        if(!result.error) refetchData(); 
    };

    const updateDocument = async (collectionName, id, data) => {
        const result = await apiCall('PUT', collectionName, id, { ...data, id });
        if(!result.error) refetchData(); 
    };

    const deleteDocument = async (collectionName, id) => {
        const result = await apiCall('DELETE', collectionName, id);
        if(!result.error) refetchData(); 
    };

    return {
        isDataReady, 
        hosts, oids, locations, dashboards,
        addDocument, updateDocument, deleteDocument
    };
};

// --- KOMPONEN MASTER DATA (CRUD) ---

// Komponen formulir Lokasi (Tidak perlu diubah)
const LocationForm = ({ locationToEdit, onSave, onCancel }) => {
    const [name, setName] = useState(locationToEdit?.name || '');
    const [address, setAddress] = useState(locationToEdit?.address || '');
    const [latitude, setLatitude] = useState(locationToEdit?.latitude || '');
    const [longitude, setLongitude] = useState(locationToEdit?.longitude || '');

    // PERBAIKAN: Gunakan useEffect untuk mengisi state saat data edit berubah
    useEffect(() => {
        if (locationToEdit) {
            setName(locationToEdit.name || '');
            setAddress(locationToEdit.address || '');
            setLatitude(locationToEdit.latitude?.toString() || '');
            setLongitude(locationToEdit.longitude?.toString() || '');
        } else {
            // Reset state saat mode tambah baru
            setName('');
            setAddress('');
            setLatitude('');
            setLongitude('');
        }
    }, [locationToEdit]);


    const handleSubmit = (e) => {
        e.preventDefault();
        const data = { name, address, latitude: parseFloat(latitude) || 0, longitude: parseFloat(longitude) || 0 };
        onSave(data);
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4 p-6">
            <Input label="Nama Lokasi" value={name} onChange={e => setName(e.target.value)} required />
            <Input label="Alamat Detail" value={address} onChange={e => setAddress(e.target.value)} />
            <Input label="Latitude" type="number" value={latitude} onChange={e => setLatitude(e.target.value)} />
            <Input label="Longitude" type="number" value={longitude} onChange={e => setLongitude(e.target.value)} />
            <div className="flex justify-end space-x-3 pt-4">
                <Button type="button" variant="secondary" onClick={onCancel}>Batal</Button>
                <Button type="submit" variant="primary">{locationToEdit ? 'Simpan Perubahan' : 'Tambah Lokasi'}</Button>
            </div>
        </form>
    );
};

// Komponen formulir OID (Tidak perlu diubah)
const OidForm = ({ oidToEdit, hosts, onSave, onCancel }) => {
    const [name, setName] = useState(oidToEdit?.name || '');
    const [oid, setOid] = useState(oidToEdit?.oid || '');
    const [type, setType] = useState(oidToEdit?.type || 'Gauge');
    const [unit, setUnit] = useState(oidToEdit?.unit || '');
    // State baru untuk menampung daftar Host yang memantau OID ini
    const [monitoredHosts, setMonitoredHosts] = useState(oidToEdit?.monitoredHosts || []); 

    // PERBAIKAN: Gunakan useEffect untuk mengisi state saat data edit berubah
    useEffect(() => {
        if (oidToEdit) {
            setName(oidToEdit.name || '');
            setOid(oidToEdit.oid || '');
            setType(oidToEdit.type || 'Gauge');
            setUnit(oidToEdit.unit || '');
            setMonitoredHosts(oidToEdit.monitoredHosts || []);
        } else {
            // Reset state saat mode tambah baru
            setName('');
            setOid('');
            setType('Gauge');
            setUnit('');
            setMonitoredHosts([]);
        }
    }, [oidToEdit]);

    const handleSubmit = (e) => {
        e.preventDefault();
        // Pastikan monitoredHosts berisi ID Host saja
        const data = { name, oid, type, unit, monitoredHosts }; 
        onSave(data);
    };

    const typeOptions = [
        { label: 'Counter (Meningkat)', value: 'Counter' },
        { label: 'Gauge (Nilai Absolut)', value: 'Gauge' },
        { label: 'Status (Binary)', value: 'Status' },
        { label: 'OctetString (Text)', value: 'OctetString' },
        { label: 'TimeTicks (Waktu)', value: 'TimeTicks' }, // Ditambahkan
    ];
    
    const handleHostToggle = (hostId) => {
        setMonitoredHosts(prev =>
            prev.includes(hostId) ? prev.filter(id => id !== hostId) : [...prev, hostId]
        );
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4 p-6">
            <Input label="Nama OID" value={name} onChange={e => setName(e.target.value)} required placeholder="Contoh: CPU Load 5s" />
            <Input label="Nilai OID" value={oid} onChange={e => setOid(e.target.value)} required placeholder="Contoh: 1.3.6.1.4.1.2021.10.1.3.1" />
            <Select label="Tipe Data" value={type} onChange={e => setType(e.target.value)} options={typeOptions} />
            <Input label="Satuan (Unit)" value={unit} onChange={e => setUnit(e.target.value)} placeholder="Contoh: % atau Mbps" />
            
            <div>
                <label className="text-sm font-medium text-gray-700 block mb-2">Host yang Memonitor OID ini:</label>
                {hosts.length === 0 && (
                    <p className="text-red-500 text-sm">Harap tambahkan Host di Master Data Host terlebih dahulu.</p>
                )}
                <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto p-2 border rounded-lg bg-gray-50">
                    {hosts.map(host => (
                        <div key={host.id} className="flex items-center space-x-2">
                            <input
                                type="checkbox"
                                id={`host-${host.id}`}
                                checked={monitoredHosts.includes(host.id)}
                                onChange={() => handleHostToggle(host.id)}
                                className="rounded text-indigo-600 focus:ring-indigo-500"
                            />
                            <label htmlFor={`host-${host.id}`} className="text-sm text-gray-800 cursor-pointer">
                                {host.name} ({host.ip})
                            </label>
                        </div>
                    ))}
                </div>
            </div>

            <div className="flex justify-end space-x-3 pt-4">
                <Button type="button" variant="secondary" onClick={onCancel}>Batal</Button>
                <Button type="submit" variant="primary">{oidToEdit ? 'Simpan Perubahan' : 'Tambah OID'}</Button>
            </div>
        </form>
    );
};

// Komponen formulir Host (Tidak perlu diubah)
const HostForm = ({ hostToEdit, locations, onSave, onCancel }) => {
    const [name, setName] = useState(hostToEdit?.name || '');
    const [ip, setIp] = useState(hostToEdit?.ip || '');
    const [community, setCommunity] = useState(hostToEdit?.community || 'public');
    const [locationId, setLocationId] = useState(hostToEdit?.locationId || '');

    // PERBAIKAN: Gunakan useEffect untuk mengisi state saat data edit berubah
    useEffect(() => {
        if (hostToEdit) {
            setName(hostToEdit.name || '');
            setIp(hostToEdit.ip || '');
            setCommunity(hostToEdit.community || 'public');
            setLocationId(hostToEdit.locationId || '');
        } else {
            // Reset state saat mode tambah baru
            setName('');
            setIp('');
            setCommunity('public');
            setLocationId('');
        }
    }, [hostToEdit]);

    const locationOptions = useMemo(() => [
        { label: 'Pilih Lokasi', value: '', disabled: true },
        ...locations.map(loc => ({ label: loc.name, value: loc.id }))
    ], [locations]);

    const handleSubmit = (e) => {
        e.preventDefault();
        // Host hanya menyimpan data dasarnya
        const data = { name, ip, community, locationId }; 
        onSave(data);
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4 p-6">
            <Input label="Nama Host" value={name} onChange={e => setName(e.target.value)} required placeholder="Contoh: Core Router Lantai 1" />
            <Input label="Alamat IP / Hostname" value={ip} onChange={e => setIp(e.target.value)} required placeholder="Contoh: 192.168.1.1" />
            <Input label="Community String" value={community} onChange={e => setCommunity(e.target.value)} required />
            <Select label="Lokasi" value={locationId} onChange={e => setLocationId(e.target.value)} options={locationOptions} required />

            <div className="flex justify-end space-x-3 pt-4">
                <Button type="button" variant="secondary" onClick={onCancel}>Batal</Button>
                <Button type="submit" variant="primary">{hostToEdit ? 'Simpan Perubahan' : 'Tambah Host'}</Button>
            </div>
        </form>
    );
};

// Menu Master Data (Tidak perlu diubah)
const MasterData = ({ data, title, collectionName, FormComponent, addDocument, updateDocument, deleteDocument, dependencies = {} }) => {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState(null);

    const handleSave = async (formData) => { // Tambahkan async
        if (editingItem) {
            await updateDocument(collectionName, editingItem.id, formData);
        } else {
            await addDocument(collectionName, formData);
        }
        setIsModalOpen(false);
        setEditingItem(null);
    };

    const handleEdit = (item) => {
        setEditingItem(item);
        setIsModalOpen(true);
    };

    const handleDelete = async (id) => { // Tambahkan async
        console.log(`Menghapus ${collectionName} dengan ID: ${id}`);
        // Menggunakan window.confirm() karena ini adalah fungsi yang valid.
        const confirmed = window.confirm(`Yakin ingin menghapus ${title} ini?`); 
        if (confirmed) { 
            await deleteDocument(collectionName, id);
        }
    };

    const columns = useMemo(() => {
        if (collectionName === 'locations') return ['Nama', 'Alamat', 'Koordinat'];
        if (collectionName === 'oids') return ['Nama', 'OID', 'Tipe', 'Satuan', 'Host Dipantau']; // Kolom baru
        if (collectionName === 'hosts') return ['Nama', 'IP', 'Community', 'Lokasi']; // OID Dipantau dihapus
        return ['Data'];
    }, [collectionName]);

    const renderCellValue = (item, col) => {
        if (col === 'Nama') return item.name;
        if (col === 'Alamat') return item.address;
        if (col === 'Koordinat') return `Lat: ${item.latitude}, Lon: ${item.longitude}`;
        if (col === 'OID') return item.oid;
        if (col === 'Tipe') return item.type;
        if (col === 'Satuan') return item.unit;
        if (col === 'IP') return item.ip;
        if (col === 'Community') return item.community;
        if (col === 'Lokasi') {
            const location = dependencies.locations?.find(loc => loc.id === item.locationId);
            return location ? location.name : 'N/A';
        }
        if (col === 'Host Dipantau') { // Logika baru
            return item.monitoredHosts?.length || 0;
        }
        return '';
    };

    return (
        <Card className="flex flex-col h-full p-6">
            <h2 className="text-2xl font-bold text-gray-800 mb-4">{title}</h2>
            <div className="flex justify-end mb-4">
                <Button icon={Plus} onClick={() => { setEditingItem(null); setIsModalOpen(true); }}>
                    Tambah {title.replace('Data', '').trim()}
                </Button>
            </div>

            <div className="overflow-x-auto flex-grow">
                <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50 sticky top-0">
                        <tr>
                            {columns.map(col => (
                                <th key={col} className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{col}</th>
                            ))}
                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Aksi</th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                        {/* PERBAIKAN: Hapus kondisi `data.length > 0` di sini. Cek kondisi hanya di bawah. */}
                        {data.map(item => (
                            <tr key={item.id} className="hover:bg-indigo-50/50 transition-colors">
                                {columns.map(col => (
                                    <td key={col} className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                                        {renderCellValue(item, col)}
                                    </td>
                                ))}
                                <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                    <div className="flex justify-end space-x-2">
                                        <Button icon={Edit} variant="secondary" onClick={() => handleEdit(item)} className="p-1.5 h-auto" title="Edit" />
                                        <Button icon={Trash2} variant="danger" onClick={() => handleDelete(item.id)} className="p-1.5 h-auto" title="Hapus" />
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {data.length === 0 && (
                <div className="text-center py-10 text-gray-500">
                    Belum ada {title.toLowerCase()} yang ditambahkan.
                </div>
            )}

            <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingItem ? `Edit ${title.replace('Data', '').trim()}` : `Tambah ${title.replace('Data', '').trim()}`}>
                <FormComponent
                    {...dependencies}
                    locationToEdit={collectionName === 'locations' ? editingItem : undefined}
                    oidToEdit={collectionName === 'oids' ? editingItem : undefined}
                    hostToEdit={collectionName === 'hosts' ? editingItem : undefined}
                    onSave={handleSave}
                    onCancel={() => setIsModalOpen(false)}
                />
            </Modal>
        </Card>
    );
};

// --- KOMPONEN WIDGET DASHBOARD ---

const LED = ({ color, isActive }) => {
    // Menyesuaikan warna LED: Merah untuk A, Kuning untuk B (sesuai standar perangkat radio umum)
    const colorClass = color === 'A' ? 'bg-red-500 shadow-red-300/80' : 'bg-yellow-500 shadow-yellow-300/80';
    const activeStyle = isActive ? 'opacity-100 ring-2 ring-white' : 'opacity-20';

    return (
        <div 
            className={`w-5 h-5 rounded-full transition-all duration-200 shadow-md ${colorClass} ${activeStyle}`}
        />
    );
};


// --- START: KOMPONEN WIDGET LEDStatusTableWidget (PTT/SQ/ACT) ---

const LEDStatusTableWidget = ({ hosts, oids, oidData, isMonitoring, widget }) => {
    // Hanya mendukung Single Host (untuk menyederhanakan konfigurasi tabel)
    const host = hosts.find(h => h.id === widget.hostId); // Mengambil host berdasarkan hostId di widget
    
    // OIDs yang terikat ke widget (digunakan untuk eksekusi logika)
    const widgetOids = oids.filter(o => widget.oidIds?.includes(o.id));
    
    // Logika Kustom dari konfigurasi widget
    const logicCode = widget.logicCode || 'return {PTT: "N/A", SQ: "N/A", ACT: "N/A"};';

    const title = `PTT/SQ/ACT Status: ${host?.name || 'Logic Error'}`;

    // 1. Ekstraksi Data OID dan Pemetaan Variabel C1, C2, ...
    const oidValues = useMemo(() => {
        if (!host) return {};

        const values = {};
        widgetOids.forEach((oid, index) => {
            const varName = `c${index + 1}`; // c1, c2, c3, ...
            const value = oidData[host.id]?.[oid.id];
            values[varName] = value;
        });
        return values;
    }, [host, oidData, widgetOids]);

        
    // 2. Eksekusi Logika Kustom
    const executionResult = useMemo(() => {
        try {
            const args = Object.keys(oidValues);
            const values = Object.values(oidValues);
            
            const executor = new Function(...args, logicCode);
            const result = executor(...values);

            // Validasi hasil: harus mengembalikan objek dengan kunci PTT, SQ, ACT
            if (result && typeof result === 'object' && ('PTT' in result) && ('SQ' in result) && ('ACT' in result)) {
                return result;
            } else {
                return { error: true, message: "Logic must return {PTT: 'A'|'B'|'N/A', SQ: 'A'|'B'|'N/A', ACT: 'A'|'B'|'N/A'}" };
            }
        } catch (e) {
            console.error("Custom Logic Execution Error:", e);
            return { error: true, message: `Execution failed: ${e.message}` };
        }
    }, [logicCode, oidValues]); 

    // 3. Status Tabel (PTT, SQ, ACT) - DIPERBAIKI untuk mendukung "AB"
    const statusRows = useMemo(() => {
        if (executionResult.error) return null;
        
        return [
            { label: 'PTT', status: executionResult.PTT },
            { label: 'SQ', status: executionResult.SQ },
            { label: 'ACT', status: executionResult.ACT },
        ];
    }, [executionResult]);
    
    const hostOid = host && widgetOids.length > 0 ? { id: host.id } : null;
    
    if (!hostOid) {
        // Render minimal UI untuk WidgetWrapper
        return (
             <div className="p-4 bg-red-100 text-red-700 rounded-xl flex items-center justify-center h-full">Widget Tidak Terkonfigurasi: Harap pilih 1 Host dan OID di pengaturan.</div>
        );
    }
    
    const hasOidError = widgetOids.some(oid => {
         const value = oidData[host.id]?.[oid.id];
         return typeof value === 'string' && (value.includes('Error') || value.includes('Not Found') || value.includes('Timeout') || value.includes('N/A'));
    });
    
    const wrapperHost = host;
    const wrapperOid = widgetOids[0]; 

    return (
        <WidgetWrapper host={wrapperHost} oid={wrapperOid} oidData={oidData} isMonitoring={isMonitoring}>
            <Card className="h-full flex flex-col p-4">
                <h4 className="text-lg font-semibold text-gray-700 mb-4 truncate">{title}</h4>
                
                {hasOidError && (
                    <div className="bg-yellow-100 p-2 rounded-lg text-sm text-yellow-800 mb-3">
                        ⚠️ Salah satu OID memiliki status error/N/A. Hasil logika mungkin tidak akurat.
                    </div>
                )}

                {statusRows ? (
                    <div className="flex-grow flex items-center justify-center">
                        <table className="divide-y divide-gray-200 border border-gray-200 rounded-lg shadow-inner w-full max-w-sm">
                            <thead className="bg-gray-50">
                                <tr>
                                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"></th>
                                    <th className="px-4 py-2 text-center text-xs font-bold text-red-500 uppercase tracking-wider">LED A (Merah)</th>
                                    <th className="px-4 py-2 text-center text-xs font-bold text-yellow-500 uppercase tracking-wider">LED B (Kuning)</th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-100">
                                {statusRows.map(row => {
                                    // Periksa jika status adalah "AB" (kedua LED aktif)
                                    const isBothActive = row.status === 'AB';
                                    
                                    return (
                                        <tr key={row.label} className="hover:bg-indigo-50/50 transition-colors">
                                            <td className="px-4 py-3 whitespace-nowrap text-sm font-semibold text-gray-900">{row.label}</td>
                                            <td className="px-4 py-3 whitespace-nowrap text-center">
                                                {isBothActive ? (
                                                    // Jika status "AB", LED A aktif
                                                    <LED color="A" isActive={true} />
                                                ) : (
                                                    // Normal case
                                                    row.status === 'A' ? <LED color="A" isActive={true} /> : <LED color="A" isActive={false} />
                                                )}
                                            </td>
                                            <td className="px-4 py-3 whitespace-nowrap text-center">
                                                {isBothActive ? (
                                                    // Jika status "AB", LED B juga aktif
                                                    <LED color="B" isActive={true} />
                                                ) : (
                                                    // Normal case
                                                    row.status === 'B' ? <LED color="B" isActive={true} /> : <LED color="B" isActive={false} />
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="flex-grow bg-red-50 p-4 rounded-lg flex flex-col justify-center text-red-700">
                        <p className="font-semibold mb-1">❌ Gagal Mengeksekusi Logika Kustom</p>
                        <p className="text-xs font-mono break-words">{executionResult.message || 'Logika tidak mengembalikan format yang benar.'}</p>
                    </div>
                )}
                
                {/* Informasi OID yang digunakan */}
                <div className="text-xs text-gray-500 border-t pt-2 mt-auto">
                    <p className="font-semibold">OID yang Terikat:</p>
                    <ul className="list-disc list-inside space-y-0.5">
                        {widgetOids.map((oid, index) => (
                            <li key={oid.id} className="truncate">{`c${index + 1}: ${oid.name} (${oid.oid}) -> Nilai: ${oidValues[`c${index + 1}`] || 'N/A'}`}</li>
                        ))}
                    </ul>
                </div>
            </Card>
        </WidgetWrapper>
    );
};

// --- END: KOMPONEN WIDGET LEDStatusTableWidget (PTT/SQ/ACT) ---


// --- START: KOMPONEN WIDGET LEDChannelTableWidget (V24 Selector) ---

const LEDChannelTableWidget = ({ hosts, oids, oidData, isMonitoring, widget }) => {
    // V24 selector memiliki 5 channel
    const CHANNELS = [1, 2, 3, 4, 5]; 
    const host = hosts.find(h => h.id === widget.hostId); 
    const widgetOids = oids.filter(o => widget.oidIds?.includes(o.id));
    const logicCode = widget.logicCode || `
        // Default logic for 5 channels (A and B status for each channel)
        // Must return an object with keys Ch1 to Ch5.
        return {
            Ch1: { A: false, B: false },
            Ch2: { A: false, B: false },
            Ch3: { A: false, B: false },
            Ch4: { A: false, B: false },
            Ch5: { A: false, B: false },
        };
    `;

    const title = `V24 Channel LED Status: ${host?.name || 'Logic Error'}`;

    // 1. Ekstraksi Data OID dan Pemetaan Variabel C1, C2, ...
    const oidValues = useMemo(() => {
        if (!host) return {};

        const values = {};
        widgetOids.forEach((oid, index) => {
            const varName = `c${index + 1}`; // c1, c2, c3, ...
            const value = oidData[host.id]?.[oid.id];
            values[varName] = value;
        });
        return values;
    }, [host, oidData, widgetOids]);

    // 2. Eksekusi Logika Kustom
    const executionResult = useMemo(() => {
        try {
            const args = Object.keys(oidValues);
            const values = Object.values(oidValues);
            
            // Executor untuk channel logic
            const executor = new Function(...args, logicCode);
            const result = executor(...values);

            // Validasi hasil: harus mengembalikan objek dengan kunci Ch1 hingga Ch5
            const requiredKeys = CHANNELS.map(c => `Ch${c}`);
            const isValid = result && typeof result === 'object' && requiredKeys.every(key => key in result);

            if (isValid) {
                return result;
            } else {
                return { 
                    error: true, 
                    message: `Logic must return object with keys: ${requiredKeys.join(', ')}` 
                };
            }
        } catch (e) {
            console.error("Custom Channel Logic Execution Error:", e);
            return { error: true, message: `Execution failed: ${e.message}` };
        }
    }, [logicCode, oidValues]); 
    
    const channelStatus = useMemo(() => {
        if (executionResult.error) return null;

        return CHANNELS.map(ch => ({
            channel: ch,
            statusA: executionResult[`Ch${ch}`]?.A || false,
            statusB: executionResult[`Ch${ch}`]?.B || false,
        }));
    }, [executionResult]);
    
    const hostOid = host && widgetOids.length > 0 ? { id: host.id } : null;
    
    if (!hostOid) {
        // Render minimal UI untuk WidgetWrapper
        return (
             <div className="p-4 bg-red-100 text-red-700 rounded-xl flex items-center justify-center h-full">Widget Tidak Terkonfigurasi: Harap pilih 1 Host dan OID di pengaturan.</div>
        );
    }
    
    const hasOidError = widgetOids.some(oid => {
         const value = oidData[host.id]?.[oid.id];
         return typeof value === 'string' && (value.includes('Error') || value.includes('Not Found') || value.includes('Timeout') || value.includes('N/A'));
    });
    
    const wrapperHost = host;
    const wrapperOid = widgetOids[0]; 

    return (
        <WidgetWrapper host={wrapperHost} oid={wrapperOid} oidData={oidData} isMonitoring={isMonitoring}>
            <Card className="h-full flex flex-col p-4">
                <h4 className="text-lg font-semibold text-gray-700 mb-4 truncate">{title}</h4>
                
                {hasOidError && (
                    <div className="bg-yellow-100 p-2 rounded-lg text-sm text-yellow-800 mb-3">
                        ⚠️ Salah satu OID memiliki status error/N/A. Hasil logika mungkin tidak akurat.
                    </div>
                )}

                {channelStatus ? (
                    <div className="flex-grow flex items-center justify-center">
                         <div className="overflow-x-auto w-full max-w-lg">
                            <table className="divide-y divide-gray-200 border border-gray-200 rounded-lg shadow-inner w-full">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="p-3 text-sm font-medium text-gray-600 uppercase">Channel</th>
                                        {CHANNELS.map(ch => (
                                            <th key={ch} className="p-3 text-sm font-bold text-gray-800">{ch}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-100">
                                    {/* Baris LED A */}
                                    <tr className="hover:bg-indigo-50/50 transition-colors">
                                        <td className="px-3 py-3 whitespace-nowrap text-sm font-semibold text-red-600">LED A (Merah)</td>
                                        {channelStatus.map(ch => (
                                            <td key={ch.channel} className="px-3 py-3 whitespace-nowrap">
                                                <LED color="A" isActive={ch.statusA} />
                                            </td>
                                        ))}
                                    </tr>
                                    {/* Baris LED B */}
                                    <tr className="hover:bg-indigo-50/50 transition-colors">
                                        <td className="px-3 py-3 whitespace-nowrap text-sm font-semibold text-yellow-600">LED B (Kuning)</td>
                                        {channelStatus.map(ch => (
                                            <td key={ch.channel} className="px-3 py-3 whitespace-nowrap">
                                                <LED color="B" isActive={ch.statusB} />
                                            </td>
                                        ))}
                                    </tr>
                                </tbody>
                            </table>
                         </div>
                    </div>
                ) : (
                    <div className="flex-grow bg-red-50 p-4 rounded-lg flex flex-col justify-center text-red-700">
                        <p className="font-semibold mb-1">❌ Gagal Mengeksekusi Logika Kustom</p>
                        <p className="text-xs font-mono break-words">{executionResult.message || 'Logika tidak mengembalikan format yang benar.'}</p>
                    </div>
                )}
                
                {/* Informasi OID yang digunakan */}
                <div className="text-xs text-gray-500 border-t pt-2 mt-auto">
                    <p className="font-semibold">OID yang Terikat:</p>
                    <ul className="list-disc list-inside space-y-0.5">
                        {widgetOids.map((oid, index) => (
                            <li key={oid.id} className="truncate">{`c${index + 1}: ${oid.name} (${oid.oid}) -> Nilai: ${oidValues[`c${index + 1}`] || 'N/A'}`}</li>
                        ))}
                    </ul>
                </div>
            </Card>
        </WidgetWrapper>
    );
};

// --- END: KOMPONEN WIDGET BARU LEDChannelTableWidget ---

// --- START: KOMPONEN WIDGET BARU LEDSelectorTableWidget (RS232 AFTN Selector) ---

const LEDSelectorTableWidget = ({ hosts, oids, oidData, isMonitoring, widget }) => {
    // RS232 AFTN Selector memiliki 4 Channel
    const CHANNELS = [1, 2, 3, 4]; 
    const host = hosts.find(h => h.id === widget.hostId); 
    const widgetOids = oids.filter(o => widget.oidIds?.includes(o.id));
    const logicCode = widget.logicCode || `
        // Default logic for 4 channels (A and B status for each channel)
        // Must return an object with keys Ch1 to Ch4.
        return {
            Ch1: { A: false, B: false },
            Ch2: { A: false, B: false },
            Ch3: { A: false, B: false },
            Ch4: { A: false, B: false },
        };
    `;

    const title = `RS232 AFTN LED Status: ${host?.name || 'Logic Error'}`;

    // 1. Ekstraksi Data OID dan Pemetaan Variabel C1, C2, ...
    const oidValues = useMemo(() => {
        if (!host) return {};

        const values = {};
        widgetOids.forEach((oid, index) => {
            const varName = `c${index + 1}`; // c1, c2, c3, ...
            const value = oidData[host.id]?.[oid.id];
            values[varName] = value;
        });
        return values;
    }, [host, oidData, widgetOids]);

    // 2. Eksekusi Logika Kustom
    // const executionResult = useMemo(() => {
    //     try {
    //         const args = Object.keys(oidValues);
    //         const values = Object.values(oidValues);
            
    //         // Executor untuk channel logic
    //         const executor = new Function(...args, logicCode);
    //         const result = executor(...values);

    //         // Validasi hasil: harus mengembalikan objek dengan kunci Ch1 hingga Ch4
    //         const requiredKeys = CHANNELS.map(c => `Ch${c}`);
    //         const isValid = result && typeof result === 'object' && requiredKeys.every(key => key in result)
    //                         && Object.keys(result).length === CHANNELS.length;

    //         if (isValid) {
    //             return result;
    //         } else {
    //             return { 
    //                 error: true, 
    //                 message: `Logic must return object with keys: ${requiredKeys.join(', ')}` 
    //             };
    //         }
    //     } catch (e) {
    //         console.error("Custom Channel Logic Execution Error:", e);
    //         return { error: true, message: `Execution failed: ${e.message}` };
    //     }
    // }, [logicCode, oidValues]); 

    // GANTI blok useMemo ini di dalam LEDDiffuserTableWidget Anda:
    const executionResult = useMemo(() => {
        try {
            const args = Object.keys(oidValues);
            const values = Object.values(oidValues);
            
            const executor = new Function(...args, logicCode);
            const result = executor(...values);

            // PERBAIKAN: Hanya Ch1 sampai Ch5 yang diwajibkan ada secara mutlak
            const requiredKeys = CHANNELS.map(c => `Ch${c}`);
            const isValid = result && typeof result === 'object' && requiredKeys.every(key => key in result);

            if (isValid) {
                // Berikan fallback aman: Jika script tidak menghasilkan properti Bypass, otomatis set false
                if (!('Bypass' in result)) {
                    result.Bypass = false;
                }
                return result;
            } else {
                return { 
                    error: true, 
                    message: `Logic must return object with keys: ${requiredKeys.join(', ')}` 
                };
            }
        } catch (e) {
            console.error("Custom Diffuser Logic Execution Error:", e);
            return { error: true, message: `Execution failed: ${e.message}` };
        }
    }, [logicCode, oidValues]);
    
    const channelStatus = useMemo(() => {
        if (executionResult.error) return null;

        return CHANNELS.map(ch => ({
            channel: ch,
            // Pastikan status adalah boolean
            statusA: !!executionResult[`Ch${ch}`]?.A,
            statusB: !!executionResult[`Ch${ch}`]?.B,
        }));
    }, [executionResult]);
    
    const hostOid = host && widgetOids.length > 0 ? { id: host.id } : null;
    
    if (!hostOid) {
        // Render minimal UI untuk WidgetWrapper
        return (
             <div className="p-4 bg-red-100 text-red-700 rounded-xl flex items-center justify-center h-full">Widget Tidak Terkonfigurasi: Harap pilih 1 Host dan OID di pengaturan.</div>
        );
    }
    
    const hasOidError = widgetOids.some(oid => {
         const value = oidData[host.id]?.[oid.id];
         return typeof value === 'string' && (value.includes('Error') || value.includes('Not Found') || value.includes('Timeout') || value.includes('N/A'));
    });
    
    const wrapperHost = host;
    const wrapperOid = widgetOids[0]; 

    return (
        <WidgetWrapper host={wrapperHost} oid={wrapperOid} oidData={oidData} isMonitoring={isMonitoring}>
            <Card className="h-full flex flex-col p-4">
                <h4 className="text-lg font-semibold text-gray-700 mb-4 truncate">{title}</h4>
                
                {hasOidError && (
                    <div className="bg-yellow-100 p-2 rounded-lg text-sm text-yellow-800 mb-3">
                        ⚠️ Salah satu OID memiliki status error/N/A. Hasil logika mungkin tidak akurat.
                    </div>
                )}

                {channelStatus ? (
                    <div className="flex-grow flex items-center justify-center">
                         <div className="overflow-x-auto w-full max-w-sm">
                            <table className="divide-y divide-gray-200 border border-gray-200 rounded-lg shadow-inner w-full">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="p-3 text-sm font-medium text-gray-600 uppercase">Channel</th>
                                        {CHANNELS.map(ch => (
                                            <th key={ch} className="p-3 text-sm font-bold text-gray-800">{ch}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-100">
                                    {/* Baris LED A */}
                                    <tr className="hover:bg-indigo-50/50 transition-colors">
                                        <td className="px-3 py-3 whitespace-nowrap text-sm font-semibold text-red-600">LED A (Merah)</td>
                                        {channelStatus.map(ch => (
                                            <td key={ch.channel} className="px-3 py-3 whitespace-nowrap">
                                                <LED color="A" isActive={ch.statusA} />
                                            </td>
                                        ))}
                                    </tr>
                                    {/* Baris LED B */}
                                    <tr className="hover:bg-indigo-50/50 transition-colors">
                                        <td className="px-3 py-3 whitespace-nowrap text-sm font-semibold text-yellow-600">LED B (Kuning)</td>
                                        {channelStatus.map(ch => (
                                            <td key={ch.channel} className="px-3 py-3 whitespace-nowrap">
                                                <LED color="B" isActive={ch.statusB} />
                                            </td>
                                        ))}
                                    </tr>
                                </tbody>
                            </table>
                         </div>
                    </div>
                ) : (
                    <div className="flex-grow bg-red-50 p-4 rounded-lg flex flex-col justify-center text-red-700">
                        <p className="font-semibold mb-1">❌ Gagal Mengeksekusi Logika Kustom</p>
                        <p className="text-xs font-mono break-words">{executionResult.message || 'Logika tidak mengembalikan format yang benar.'}</p>
                    </div>
                )}
                
                {/* Informasi OID yang digunakan */}
                <div className="text-xs text-gray-500 border-t pt-2 mt-auto">
                    <p className="font-semibold">OID yang Terikat:</p>
                    <ul className="list-disc list-inside space-y-0.5">
                        {widgetOids.map((oid, index) => (
                            <li key={oid.id} className="truncate">{`c${index + 1}: ${oid.name} (${oid.oid}) -> Nilai: ${oidValues[`c${index + 1}`] || 'N/A'}`}</li>
                        ))}
                    </ul>
                </div>
            </Card>
        </WidgetWrapper>
    );
};

// --- END: KOMPONEN WIDGET BARU LEDSelectorTableWidget ---

// --- START: KOMPONEN WIDGET BARU LEDDiffuserTableWidget (V24 Diffuser 5CH) ---

const LEDDiffuserTableWidget = ({ hosts, oids, oidData, isMonitoring, widget }) => {
    // V24 Diffuser memiliki 5 Channel LED dan 1 LED Bypass
    const CHANNELS = [1, 2, 3, 4, 5]; 
    const host = hosts.find(h => h.id === widget.hostId); 
    const widgetOids = oids.filter(o => widget.oidIds?.includes(o.id)); // Diharapkan 6 OID
    
    // Logika kustom yang memetakan 6 OID ke status 5 Channel (boolean) + 1 Bypass (boolean)
    const logicCode = widget.logicCode || `
        // Default logic for V24 Diffuser (5 Channel, 1 Bypass)
        // OID inputs: c1..c6 (6 OID diharapkan)
        // Output harus memiliki kunci Ch1 hingga Ch5, dan Bypass.
        
        // Asumsi: OID c1 sampai c5 adalah status Channel 1-5 (1=ON/Aktif, 0=OFF/Tidak Aktif)
        // Asumsi: OID c6 adalah status Bypass (1=ON/Aktif, 0=OFF/Tidak Aktif)
        
        const val1 = parseFloat(c1) || 0; // Ch1 Status
        const val2 = parseFloat(c2) || 0; // Ch2 Status
        const val3 = parseFloat(c3) || 0; // Ch3 Status
        const val4 = parseFloat(c4) || 0; // Ch4 Status
        const val5 = parseFloat(c5) || 0; // Ch5 Status
        const val6 = parseFloat(c6) || 0; // Bypass Status

        return {
            Ch1: val1 === 1,
            Ch2: val2 === 1,
            Ch3: val3 === 1,
            Ch4: val4 === 1,
            Ch5: val5 === 1,
            Bypass: val6 === 1,
        };
    `;

    const title = `V24 Diffuser 5CH LED Status: ${host?.name || 'Logic Error'}`;

    // 1. Ekstraksi Data OID dan Pemetaan Variabel C1, C2, ...
    const oidValues = useMemo(() => {
        if (!host) return {};

        const values = {};
        widgetOids.forEach((oid, index) => {
            const varName = `c${index + 1}`; // c1, c2, c3, ...
            const value = oidData[host.id]?.[oid.id];
            values[varName] = value;
        });
        return values;
    }, [host, oidData, widgetOids]);

    // 2. Eksekusi Logika Kustom
    const executionResult = useMemo(() => {
        try {
            const args = Object.keys(oidValues);
            const values = Object.values(oidValues);
            
            // Executor untuk channel logic
            const executor = new Function(...args, logicCode);
            const result = executor(...values);

            // Validasi hasil: harus mengembalikan objek dengan kunci Ch1 hingga Ch5 dan Bypass
            const requiredKeys = [...CHANNELS.map(c => `Ch${c}`)];
            const isValid = result && typeof result === 'object' && requiredKeys.every(key => key in result)
                            && Object.keys(result).length === requiredKeys.length;

            if (isValid) {
                return result;
            } else {
                return { 
                    error: true, 
                    message: `Logic must return object with keys: ${requiredKeys.join(', ')}` 
                };
            }
        } catch (e) {
            console.error("Custom Diffuser Logic Execution Error:", e);
            return { error: true, message: `Execution failed: ${e.message}` };
        }
    }, [logicCode, oidValues]); 
    
    // Status LED yang akan ditampilkan
    const ledStatus = useMemo(() => {
        if (executionResult.error) return null;

        const statusArray = CHANNELS.map(ch => ({
            label: `CH ${ch}`,
            isActive: !!executionResult[`Ch${ch}`],
            color: 'A' // Di sini, LED hanya memiliki 1 status (ON/OFF), kita gunakan 'A' untuk Merah/Default
        }));
        
        // Tambahkan Status Bypass
        // statusArray.push({
        //     label: 'Bypass',
        //     isActive: !!executionResult.Bypass,
        //     color: 'B' // Gunakan 'B' untuk warna Kuning/Sekunder untuk Bypass
        // });

        return statusArray;
    }, [executionResult]);
    
    const hostOid = host && widgetOids.length > 0 ? { id: host.id } : null;
    
    if (!hostOid) {
         // Render minimal UI untuk WidgetWrapper
        return (
             <div className="p-4 bg-red-100 text-red-700 rounded-xl flex items-center justify-center h-full">Widget Tidak Terkonfigurasi: Harap pilih 1 Host dan OID di pengaturan.</div>
        );
    }
    
    const hasOidError = widgetOids.some(oid => {
         const value = oidData[host.id]?.[oid.id];
         return typeof value === 'string' && (value.includes('Error') || value.includes('Not Found') || value.includes('Timeout') || value.includes('N/A'));
    });
    
    const wrapperHost = host;
    const wrapperOid = widgetOids[0]; 

    return (
        <WidgetWrapper host={wrapperHost} oid={wrapperOid} oidData={oidData} isMonitoring={isMonitoring}>
            <Card className="h-full flex flex-col p-4">
                <h4 className="text-lg font-semibold text-gray-700 mb-4 truncate">{title}</h4>
                
                {hasOidError && (
                    <div className="bg-yellow-100 p-2 rounded-lg text-sm text-yellow-800 mb-3">
                        ⚠️ Salah satu OID memiliki status error/N/A. Hasil logika mungkin tidak akurat.
                    </div>
                )}

                {ledStatus ? (
                    <div className="flex-grow flex items-center justify-center">
                         <div className="w-full max-w-sm">
                            <table className="min-w-full divide-y divide-gray-200 border border-gray-200 rounded-lg shadow-inner">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                                        <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase">LED</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-100">
                                    {ledStatus.map(item => (
                                        <tr key={item.label} className={`hover:bg-indigo-50/50 transition-colors ${item.label === 'Bypass' ? 'bg-indigo-50 font-bold' : ''}`}>
                                            <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">{item.label}</td>
                                            <td className="px-4 py-3 whitespace-nowrap text-center">
                                                {/* Menggunakan LED sederhana (Merah untuk A, Kuning untuk B/Bypass) */}
                                                <LED color={item.color} isActive={item.isActive} />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                         </div>
                    </div>
                ) : (
                    <div className="flex-grow bg-red-50 p-4 rounded-lg flex flex-col justify-center text-red-700">
                        <p className="font-semibold mb-1">❌ Gagal Mengeksekusi Logika Kustom</p>
                        <p className="text-xs font-mono break-words">{executionResult.message || 'Logika tidak mengembalikan format yang benar.'}</p>
                    </div>
                )}
                
                {/* Informasi OID yang digunakan */}
                {/* <div className="text-xs text-gray-500 border-t pt-2 mt-auto">
                    <p className="font-semibold">OID yang Terikat (Harap ikat 6 OID):</p>
                    <ul className="list-disc list-inside space-y-0.5">
                        {widgetOids.map((oid, index) => (
                            <li key={oid.id} className="truncate">{`c${index + 1}: ${oid.name} (${oid.oid}) -> Nilai: ${oidValues[`c${index + 1}`] || 'N/A'}`}</li>
                        ))}
                    </ul>
                </div> */}
            </Card>
        </WidgetWrapper>
    );
};

// --- START: KOMPONEN WIDGET BARU LEDOutputGridWidget (Visual Panel 2x5) ---

const LEDOutputGridWidget = ({ hosts, oids, oidData, isMonitoring, widget }) => {
    const CHANNELS = [1, 2, 3, 4, 5]; 
    const host = hosts.find(h => h.id === widget.hostId); 
    const widgetOids = oids.filter(o => widget.oidIds?.includes(o.id));
    
    // Default logic untuk 5 channel A & B
    const logicCode = widget.logicCode || `
        return {
            Ch1: { A: false, B: false },
            Ch2: { A: false, B: false },
            Ch3: { A: false, B: false },
            Ch4: { A: false, B: false },
            Ch5: { A: false, B: false },
        };
    `;

    const oidValues = useMemo(() => {
        if (!host) return {};
        const values = {};
        widgetOids.forEach((oid, index) => {
            const varName = `c${index + 1}`;
            values[varName] = oidData[host.id]?.[oid.id];
        });
        return values;
    }, [host, oidData, widgetOids]);

    const executionResult = useMemo(() => {
        try {
            const args = Object.keys(oidValues);
            const values = Object.values(oidValues);
            const executor = new Function(...args, logicCode);
            const result = executor(...values);
            return result || {};
        } catch (e) {
            return { error: true, message: e.message };
        }
    }, [logicCode, oidValues]);

    if (!host || widgetOids.length === 0) {
        return <div className="p-4 bg-red-100 text-red-700 rounded-xl flex items-center justify-center h-full text-center text-xs">Konfigurasi Belum Lengkap: Pilih 1 Host & OID.</div>;
    }

    return (
        <WidgetWrapper host={host} oid={widgetOids[0]} oidData={oidData} isMonitoring={isMonitoring}>
            <Card className="h-full flex flex-col p-4 bg-gray-900 border-gray-700 shadow-2xl">
                <h4 className="text-sm font-bold text-gray-300 mb-6 uppercase tracking-widest text-center border-b border-gray-700 pb-2">
                    — OUTPUT PANEL —
                </h4>
                
                <div className="flex-grow flex flex-col justify-center space-y-8">
                    {/* Baris A */}
                    <div className="flex items-center justify-between px-2">
                        <span className="text-xl font-bold text-gray-500 w-6">A</span>
                        <div className="flex flex-1 justify-around">
                            {CHANNELS.map(ch => (
                                <div key={`A-${ch}`} className="flex flex-col items-center space-y-2">
                                    <LED color="A" isActive={executionResult[`Ch${ch}`]?.A} />
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Baris B */}
                    <div className="flex items-center justify-between px-2">
                        <span className="text-xl font-bold text-gray-500 w-6">B</span>
                        <div className="flex flex-1 justify-around">
                            {CHANNELS.map(ch => (
                                <div key={`B-${ch}`} className="flex flex-col items-center space-y-2">
                                    <LED color="B" isActive={executionResult[`Ch${ch}`]?.B} />
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Label Angka 1-5 */}
                    <div className="flex items-center justify-between px-2">
                        <span className="w-6"></span>
                        <div className="flex flex-1 justify-around">
                            {CHANNELS.map(ch => (
                                <span key={`label-${ch}`} className="text-lg font-bold text-gray-400">{ch}</span>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="mt-4 pt-2 border-t border-gray-800 text-[10px] text-gray-500 truncate italic">
                    Host: {host.name}
                </div>
            </Card>
        </WidgetWrapper>
    );
};

// --- END: KOMPONEN WIDGET BARU LEDDiffuserTableWidget ---


// Komponen wrapper yang menampilkan loading/error
const WidgetWrapper = ({ children, host, oid, oidData, isMonitoring }) => {
    // Jika host/oid adalah array, gunakan elemen pertama untuk status.
    const hostId = Array.isArray(host) ? host[0]?.id : host?.id;
    const oidId = Array.isArray(oid) ? oid[0]?.id : oid?.id;

    const dataKey = hostId && oidId ? `${hostId}-${oidId}` : null;
    
    // Status data saat ini (termasuk string error dari monitoring)
    const status = dataKey ? oidData[hostId]?.[oidId] : null;
    
    const isError = typeof status === 'string' && (status.includes('Error') || status.includes('Not Found') || status.includes('Timeout') || status.includes('N/A'));

    if (!dataKey) {
        // Ini mungkin terjadi jika widget multi-select dipanggil dengan array kosong
         if (!Array.isArray(host) && !Array(oid)) {
            // Kita kembalikan children agar pesan error kustom (dari komponen LED)
            // yang sudah kita buat sebelumnya tetap dirender,
            // DAN WidgetMenu tetap di luar (ditangani oleh renderWidget).
            return children;
        }
    }
    
    // Indikator Loading
    if (isMonitoring && !isError) {
        return (
            <Card className="flex items-center justify-center h-full bg-indigo-50/50 p-4">
                <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
                <span className="ml-3 text-indigo-600">Mengambil Data SNMP...</span>
            </Card>
        );
    }

    if (isError) {
        const hostName = Array.isArray(host) ? host[0]?.name : host?.name;
        const oidName = Array.isArray(oid) ? oid[0]?.name : oid?.name;
        
        return (
            <Card className="flex flex-col justify-center items-center h-full bg-red-100 text-red-700 border-2 border-red-500 border-dashed p-4">
                <Zap className="w-8 h-8 mb-2" />
                <h4 className="text-lg font-bold truncate w-full px-2 text-center">{hostName} - {oidName}</h4>
                <p className="font-semibold mt-1">Status: {status}</p>
                <p className="text-xs mt-1 text-gray-600">(Periksa koneksi atau community string)</p>
            </Card>
        );
    }

    // Render widget jika tidak ada error dan tidak sedang loading (atau loading sudah selesai)
    return children;
}

// Widget Indikator Nyala/Mati (Hanya Mendukung Single ID) - DIPERBAIKI
// Widget Indikator Nyala/Mati - PERBAIKAN SIMPLE
const IndicatorWidget = ({ host, oid, oidData, hostName, oidName, unit, isMonitoring }) => {
    const value = oidData[host.id]?.[oid.id];
    
    // PERBAIKAN SIMPLE: Cek apakah nilai valid (termasuk 0)
    const isValid = value !== undefined && value !== null && 
                   !(typeof value === 'string' && 
                    (value.includes('Error') || 
                     value.includes('Not Found') || 
                     value.includes('Timeout') || 
                     value.includes('N/A')));
    
    // PERBAIKAN SIMPLE: Parse nilai numerik
    let numericValue = 0;
    if (isValid) {
        if (typeof value === 'number') {
            numericValue = value;
        } else if (typeof value === 'string') {
            const parsed = parseFloat(value);
            numericValue = isNaN(parsed) ? 0 : parsed;
        }
    }
    
    // PERBAIKAN SIMPLE: Tentukan status
    const isUp = numericValue > 0;
    const statusText = isUp ? 'NYALA' : 'MATI';
    const color = isUp ? 'bg-green-500' : 'bg-red-500';

    return (
        <WidgetWrapper host={host} oid={oid} oidData={oidData} isMonitoring={isMonitoring}>
            <Card className="text-center flex flex-col justify-center items-center h-full p-4">
                <h4 className="text-lg font-semibold text-gray-700 truncate w-full">{hostName} - {oidName}</h4>
                
                {!isValid ? (
                    <div className="flex flex-col items-center">
                        <Table className="w-12 h-12 text-gray-500 my-4" />
                        <p className="text-3xl font-extrabold text-gray-800 break-words max-w-full p-1">
                            {value || 'N/A'}
                        </p>
                        <p className="text-sm text-gray-500 mt-1">(Data Error)</p>
                    </div>
                ) : (
                    <>
                        <div className={`w-16 h-16 rounded-full ${color} flex items-center justify-center my-4 shadow-xl ring-4 ring-white`}>
                            <Zap className="w-8 h-8 text-white" />
                        </div>
                        <p className="text-3xl font-extrabold text-gray-800">{statusText}</p>
                        <p className="text-sm text-gray-500 mt-1">
                            Nilai: {numericValue} {unit}
                        </p>
                    </>
                )}
            </Card>
        </WidgetWrapper>
    );
};


// Widget Grafik / Chart (Hanya Mendukung Single ID) - DIPERBAIKI
// Widget Grafik / Chart (Hanya Mendukung Single ID) - DIPERBAIKI SEDERHANA
const ChartWidget = ({ host, oid, oidData, history, hostName, oidName, unit, isMonitoring }) => {
    const hostId = host.id;
    const oidId = oid.id;

    const hostOidHistory = history[hostId]?.[oidId] || [];

    const data = hostOidHistory.map((value, index) => ({
        name: `${hostOidHistory.length - index}`,
        value: value || 0
    }));

    return (
        <WidgetWrapper host={host} oid={oid} oidData={oidData} isMonitoring={isMonitoring}>
            <Card className="h-full flex flex-col p-4">
                <h4 className="text-lg font-semibold text-gray-700 mb-4 truncate">{hostName} - {oidName} ({unit})</h4>
                {data.length > 0 ? (
                    // PERBAIKAN SEDERHANA: Container dengan dimensi fixed
                    <div className="w-full h-64">
                        <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={data} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
                                <XAxis dataKey="name" stroke="#6b7280" domain={['auto', 'auto']} reversed={true} />
                                <YAxis stroke="#6b7280" />
                                <Tooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 4px rgba(0,0,0,0.1)' }} />
                                <Line type="monotone" dataKey="value" stroke="#4f46e5" strokeWidth={2} dot={false} name={oidName} unit={unit} />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                ) : (
                     <div className="flex-grow flex items-center justify-center text-gray-500">
                        Belum ada data historis yang terkumpul.
                    </div>
                )}
            </Card>
        </WidgetWrapper>
    );
};


// --- START: MultiChartWidget Baru - DIPERBAIKI ---

// const MultiChartWidget = ({ hosts, oids, oidData, history, isMonitoring }) => {
    
//     // State untuk filter waktu
//     const [timeFilter, setTimeFilter] = useState('realtime');
    
//     // 1. Data history dengan timestamp simulasi
//     const chartKeys = useMemo(() => {
//         return hosts.flatMap(host => 
//             oids.map(oid => {
//                 const rawHistory = history[host.id]?.[oid.id] || [];
                
//                 // Simulasikan timestamp untuk setiap data point
//                 const now = new Date();
//                 const historyWithTime = rawHistory.map((value, index) => ({
//                     value: value,
//                     // Setiap data point adalah 5 detik sebelumnya dari data terbaru
//                     timestamp: new Date(now.getTime() - (rawHistory.length - index - 1) * 5000),
//                     index: index
//                 }));
                
//                 return {
//                     dataKey: `${host.id}_${oid.id}`,
//                     name: `${host.name} / ${oid.name} (${oid.unit})`,
//                     color: getRandomColor(),
//                     history: historyWithTime,
//                     hostName: host.name,
//                     oidName: oid.name
//                 };
//             })
//         ).filter(item => item.history.length > 0);
//     }, [hosts, oids, history]);

//     // 2. Filter data berdasarkan waktu yang dipilih
//     const filteredChartKeys = useMemo(() => {
//         if (chartKeys.length === 0) return [];
        
//         const now = new Date();
//         let timeThreshold;
        
//         // Tentukan threshold waktu berdasarkan filter
//         switch (timeFilter) {
//             case 'realtime':
//                 timeThreshold = 10 * 60 * 1000; // 10 menit
//                 break;
//             case '30min':
//                 timeThreshold = 30 * 60 * 1000; // 30 menit
//                 break;
//             case '1hour':
//                 timeThreshold = 60 * 60 * 1000; // 1 jam
//                 break;
//             case '5hour':
//                 timeThreshold = 5 * 60 * 60 * 1000; // 5 jam
//                 break;
//             case '1day':
//                 timeThreshold = 24 * 60 * 60 * 1000; // 1 hari
//                 break;
//             case 'all':
//             default:
//                 timeThreshold = null; // Semua data
//         }
        
//         return chartKeys.map(key => {
//             let filteredHistory;
            
//             if (timeThreshold === null) {
//                 // Ambil semua data
//                 filteredHistory = key.history;
//             } else {
//                 // Filter berdasarkan timestamp
//                 const cutoffTime = now.getTime() - timeThreshold;
//                 filteredHistory = key.history.filter(item => 
//                     item.timestamp.getTime() >= cutoffTime
//                 );
//             }
            
//             // Batasi maksimal 500 data point untuk performa
//             if (filteredHistory.length > 500) {
//                 // Downsampling untuk data yang sangat banyak
//                 const interval = Math.ceil(filteredHistory.length / 500);
//                 filteredHistory = filteredHistory.filter((_, index) => index % interval === 0);
//             }
            
//             return {
//                 ...key,
//                 history: filteredHistory
//             };
//         }).filter(item => item.history.length > 0);
//     }, [chartKeys, timeFilter]);

//     // 3. Siapkan data untuk chart - PERBAIKAN: Gunakan objek biasa, bukan Map
//     const chartData = useMemo(() => {
//         if (filteredChartKeys.length === 0) return [];
        
//         // Kumpulkan semua timestamp unik
//         const timeObjects = {};
        
//         filteredChartKeys.forEach(key => {
//             key.history.forEach(item => {
//                 const time = item.timestamp.getTime();
//                 const timeKey = time.toString();
                
//                 if (!timeObjects[timeKey]) {
//                     timeObjects[timeKey] = {
//                         timestamp: new Date(time),
//                         timeValue: time,
//                         index: 0
//                     };
//                 }
//             });
//         });
        
//         // Konversi ke array dan urutkan
//         const timeArray = Object.values(timeObjects)
//             .sort((a, b) => a.timeValue - b.timeValue);
        
//         // Cari waktu mulai dan akhir
//         const minTime = timeArray.length > 0 ? timeArray[0].timeValue : Date.now();
//         const maxTime = timeArray.length > 0 ? timeArray[timeArray.length - 1].timeValue : Date.now();
//         const timeRange = maxTime - minTime;
        
//         // Format waktu untuk display
//         timeArray.forEach((item, index) => {
//             const date = item.timestamp;
            
//             // Format berdasarkan rentang waktu
//             let timeString;
            
//             if (timeRange <= 10 * 60 * 1000) { // <= 10 menit
//                 timeString = `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}:${date.getSeconds().toString().padStart(2, '0')}`;
//             } else if (timeRange <= 60 * 60 * 1000) { // <= 1 jam
//                 timeString = `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
//             } else if (timeRange <= 5 * 60 * 60 * 1000) { // <= 5 jam
//                 // Tampilkan setiap 30 menit
//                 if (date.getMinutes() % 30 === 0) {
//                     timeString = `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
//                 } else {
//                     timeString = '';
//                 }
//             } else { // > 5 jam
//                 // Tampilkan setiap jam
//                 if (date.getMinutes() === 0) {
//                     timeString = `${date.getHours().toString().padStart(2, '0')}:00`;
//                 } else {
//                     timeString = '';
//                 }
//             }
            
//             item.name = timeString;
//             item.fullTime = date.toLocaleTimeString([], { 
//                 hour: '2-digit', 
//                 minute: '2-digit',
//                 second: timeRange <= 10 * 60 * 1000 ? '2-digit' : undefined
//             });
//             item.date = date.toLocaleDateString();
//             item.index = index;
//         });
        
//         // Filter out empty time strings
//         const filteredTimeArray = timeArray.filter(item => item.name !== '');
        
//         // Buat data chart dengan semua nilai
//         const chartData = filteredTimeArray.map(timeItem => {
//             const dataPoint = { ...timeItem };
            
//             filteredChartKeys.forEach(key => {
//                 // Cari nilai yang paling dekat dengan timestamp ini
//                 let closestItem = null;
//                 let closestDiff = Infinity;
                
//                 key.history.forEach(item => {
//                     const diff = Math.abs(item.timestamp.getTime() - timeItem.timeValue);
//                     if (diff < closestDiff) {
//                         closestDiff = diff;
//                         closestItem = item;
//                     }
//                 });
                
//                 // Jika perbedaan waktu tidak terlalu besar (< 30 detik), gunakan nilainya
//                 if (closestItem && closestDiff < 30000) {
//                     dataPoint[key.dataKey] = closestItem.value;
//                 }
//             });
            
//             return dataPoint;
//         });
        
//         return chartData;
//     }, [filteredChartKeys]);

//     // 4. Hitung lebar chart
//     const minChartWidth = useMemo(() => {
//         if (chartData.length === 0) return 800;
        
//         const baseWidth = 800;
//         const dataPoints = chartData.length;
        
//         if (dataPoints <= 20) {
//             return baseWidth;
//         } else if (dataPoints <= 50) {
//             return dataPoints * 40;
//         } else if (dataPoints <= 100) {
//             return dataPoints * 30;
//         } else if (dataPoints <= 200) {
//             return dataPoints * 20;
//         } else {
//             return dataPoints * 10;
//         }
//     }, [chartData.length]);

//     // 5. Custom Tooltip
//     const CustomTooltip = ({ active, payload, label }) => {
//         if (active && payload && payload.length) {
//             const dataPoint = chartData.find(item => item.name === label);
//             if (!dataPoint) return null;
            
//             return (
//                 <div className="bg-white p-3 border border-gray-300 rounded-lg shadow-lg text-sm min-w-[250px]">
//                     <div className="mb-2">
//                         <div className="font-bold text-gray-700">{dataPoint.date}</div>
//                         <div className="text-gray-600">{dataPoint.fullTime}</div>
//                     </div>
//                     <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
//                         {payload.map((item, index) => (
//                             <div key={index} className="flex items-center justify-between">
//                                 <div className="flex items-center flex-1 min-w-0">
//                                     <div 
//                                         className="w-3 h-3 rounded-full mr-2 flex-shrink-0" 
//                                         style={{ backgroundColor: item.color }}
//                                     />
//                                     <span className="text-gray-700 text-xs truncate">{item.name}</span>
//                                 </div>
//                                 <span className="font-bold ml-2" style={{ color: item.color }}>
//                                     {typeof item.value === 'number' ? item.value.toFixed(2) : item.value}
//                                 </span>
//                             </div>
//                         ))}
//                     </div>
//                 </div>
//             );
//         }
//         return null;
//     };

//     // Opsi filter waktu
//     const timeFilterOptions = [
//         { value: 'realtime', label: '10 Menit Terakhir' },
//         { value: '30min', label: '30 Menit Terakhir' },
//         { value: '1hour', label: '1 Jam Terakhir' },
//         { value: '5hour', label: '5 Jam Terakhir' },
//         { value: '1day', label: '1 Hari Terakhir' },
//         { value: 'all', label: 'Semua Data' }
//     ];

//     return (
//         <WidgetWrapper host={hosts} oid={oids} oidData={oidData} isMonitoring={isMonitoring}>
//             <Card className="h-full flex flex-col p-4">
//                 <div className="flex justify-between items-center mb-4">
//                     <h4 className="text-lg font-semibold text-gray-700 truncate">
//                         Multi Grafik ({oids.length} OID × {hosts.length} Host)
//                     </h4>
                    
//                     {/* Filter Waktu */}
//                     <div className="flex items-center space-x-4">
//                         <div className="flex flex-col">
//                             <label className="text-xs text-gray-500 mb-1">Rentang Waktu</label>
//                             <select
//                                 value={timeFilter}
//                                 onChange={(e) => {
//                                     setTimeFilter(e.target.value);
//                                 }}
//                                 className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-indigo-500 focus:border-indigo-500 min-w-[160px] bg-white"
//                             >
//                                 {timeFilterOptions.map(option => (
//                                     <option key={option.value} value={option.value}>
//                                         {option.label}
//                                     </option>
//                                 ))}
//                             </select>
//                         </div>
                        
//                         {/* Info Data */}
//                         <div className="hidden md:flex flex-col">
//                             <label className="text-xs text-gray-500 mb-1">Info</label>
//                             <div className="text-sm text-gray-700">
//                                 {chartData.length} titik data
//                             </div>
//                         </div>
//                     </div>
//                 </div>
                
//                 {chartData.length > 0 ? (
//                     <>
//                         {/* Container Chart dengan Scroll */}
//                         <div className="relative w-full h-64">
//                             {/* Scroll Container */}
//                             <div className="absolute inset-0 overflow-x-auto overflow-y-hidden">
//                                 <div style={{ minWidth: `${minChartWidth}px`, height: '100%' }}>
//                                     <ResponsiveContainer width="100%" height="100%">
//                                         <LineChart 
//                                             data={chartData} 
//                                             margin={{ top: 10, right: 30, left: 20, bottom: 30 }}
//                                         >
//                                             <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
//                                             <XAxis 
//                                                 dataKey="name" 
//                                                 stroke="#6b7280"
//                                                 angle={chartData.length > 50 ? -45 : 0}
//                                                 textAnchor={chartData.length > 50 ? "end" : "middle"}
//                                                 height={chartData.length > 50 ? 70 : 40}
//                                                 tick={{ fontSize: Math.max(9, 12 - Math.floor(chartData.length / 50)) }}
//                                                 interval={chartData.length > 100 ? "preserveStartEnd" : 0}
//                                                 tickMargin={10}
//                                             />
//                                             <YAxis 
//                                                 stroke="#6b7280"
//                                                 tick={{ fontSize: 11 }}
//                                                 width={50}
//                                                 tickFormatter={(value) => typeof value === 'number' ? value.toFixed(1) : value}
//                                             />
//                                             <Tooltip content={<CustomTooltip />} />
//                                             <Legend 
//                                                 wrapperStyle={{ 
//                                                     paddingTop: '5px', 
//                                                     fontSize: '10px',
//                                                     whiteSpace: 'nowrap'
//                                                 }}
//                                                 layout="horizontal"
//                                                 verticalAlign="top"
//                                                 height={30}
//                                             />
                                            
//                                             {filteredChartKeys.slice(0, 8).map(key => (
//                                                 <Line 
//                                                     key={key.dataKey}
//                                                     type="monotone" 
//                                                     dataKey={key.dataKey} 
//                                                     stroke={key.color} 
//                                                     strokeWidth={1.5} 
//                                                     dot={chartData.length < 100 ? { r: 2 } : false}
//                                                     activeDot={{ r: 4 }}
//                                                     name={key.name}
//                                                     connectNulls={true}
//                                                 />
//                                             ))}
//                                         </LineChart>
//                                     </ResponsiveContainer>
//                                 </div>
//                             </div>
                            
//                             {/* Scroll Indicator */}
//                             {minChartWidth > 800 && (
//                                 <div className="absolute bottom-2 left-1/2 transform -translate-x-1/2 bg-black bg-opacity-70 text-white text-xs px-3 py-1 rounded-full">
//                                     ← Gulir untuk melihat lebih banyak →
//                                 </div>
//                             )}
//                         </div>
                        
//                         {/* Info Footer */}
//                         <div className="mt-4 pt-3 border-t border-gray-200">
//                             <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
//                                 <div className="text-xs text-gray-500">
//                                     <span className="font-medium">Filter aktif: </span>
//                                     <span className="text-indigo-600">
//                                         {timeFilterOptions.find(opt => opt.value === timeFilter)?.label}
//                                     </span>
//                                     <span className="mx-2">•</span>
//                                     <span>Data: {chartData.length} titik</span>
//                                     <span className="mx-2">•</span>
//                                     <span>Series: {Math.min(filteredChartKeys.length, 8)}/{filteredChartKeys.length}</span>
//                                 </div>
                                
//                                 <div className="text-xs text-gray-500 flex items-center">
//                                     <svg className="w-4 h-4 mr-1 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
//                                         <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
//                                     </svg>
//                                     Pilih filter waktu untuk melihat data dalam rentang berbeda
//                                 </div>
//                             </div>
//                         </div>
//                     </>
//                 ) : (
//                     <div className="flex-grow flex flex-col items-center justify-center text-gray-500 p-6">
//                         <TrendingUp className="w-16 h-16 text-gray-300 mb-4" />
//                         <p className="text-center font-medium mb-2">Tidak ada data yang cocok</p>
//                         <p className="text-sm text-gray-400 text-center max-w-md mb-4">
//                             {timeFilter === 'all' 
//                                 ? 'Data history belum tersedia. Tunggu beberapa saat untuk monitoring data.'
//                                 : `Tidak ada data untuk rentang ${timeFilterOptions.find(opt => opt.value === timeFilter)?.label.toLowerCase()}.`}
//                         </p>
//                         <div className="flex flex-wrap gap-2 justify-center">
//                             {timeFilterOptions.map(option => (
//                                 <button
//                                     key={option.value}
//                                     onClick={() => setTimeFilter(option.value)}
//                                     className={`px-3 py-1 text-xs rounded-full ${
//                                         timeFilter === option.value 
//                                             ? 'bg-indigo-100 text-indigo-700 border border-indigo-300' 
//                                             : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
//                                     }`}
//                                 >
//                                     {option.label}
//                                 </button>
//                             ))}
//                         </div>
//                     </div>
//                 )}
//             </Card>
//         </WidgetWrapper>
//     );
// };

// PERBAIKAN SEDERHANA: Versi lebih sederhana tanpa opsi filter waktu, hanya menampilkan data realtime (10 menit terakhir)
const MultiChartWidget = ({ hosts, oids, oidData, history, isMonitoring }) => {
    const [timeFilter, setTimeFilter] = useState('realtime');
    
    // AMAN: Jika hosts atau oids kosong karena filter lokasi, return kontainer kosong yang aman
    if (!hosts || hosts.length === 0 || !oids || oids.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center h-full text-gray-400 p-4 bg-gray-50 rounded-xl border border-dashed text-xs">
                <TrendingUp className="w-8 h-8 mb-2 opacity-50" />
                <span>Tidak ada Host/OID yang aktif di lokasi ini</span>
            </div>
        );
    }
    
    const chartKeys = useMemo(() => {
        return hosts.flatMap(host => 
            oids.map(oid => {
                const rawHistory = history[host.id]?.[oid.id] || [];
                const now = new Date();
                const historyWithTime = rawHistory.map((value, index) => ({
                    value: value,
                    timestamp: new Date(now.getTime() - (rawHistory.length - index - 1) * 5000),
                    index: index
                }));
                
                return {
                    dataKey: `${host.id}_${oid.id}`,
                    name: `${host.name} / ${oid.name} (${oid.unit})`,
                    color: getRandomColor(),
                    history: historyWithTime,
                    hostName: host.name,
                    oidName: oid.name
                };
            })
        ).filter(item => item.history.length > 0);
    }, [hosts, oids, history]);

    const filteredChartKeys = useMemo(() => {
        if (chartKeys.length === 0) return [];
        const now = new Date();
        let timeThreshold;
        
        switch (timeFilter) {
            case 'realtime': timeThreshold = 10 * 60 * 1000; break;
            case '30min': timeThreshold = 30 * 60 * 1000; break;
            case '1hour': timeThreshold = 60 * 60 * 1000; break;
            case '5hour': timeThreshold = 5 * 60 * 60 * 1000; break;
            case '1day': timeThreshold = 24 * 60 * 60 * 1000; break;
            default: timeThreshold = null;
        }
        
        return chartKeys.map(key => {
            let filteredHistory = timeThreshold === null 
                ? key.history 
                : key.history.filter(item => item.timestamp.getTime() >= now.getTime() - timeThreshold);
            
            if (filteredHistory.length > 500) {
                const interval = Math.ceil(filteredHistory.length / 500);
                filteredHistory = filteredHistory.filter((_, index) => index % interval === 0);
            }
            return { ...key, history: filteredHistory };
        }).filter(item => item.history.length > 0);
    }, [chartKeys, timeFilter]);

    const chartData = useMemo(() => {
        if (filteredChartKeys.length === 0) return [];
        const timeObjects = {};
        
        filteredChartKeys.forEach(key => {
            key.history.forEach(item => {
                const time = item.timestamp.getTime();
                timeObjects[time.toString()] = { timestamp: new Date(time), timeValue: time, index: 0 };
            });
        });
        
        const timeArray = Object.values(timeObjects).sort((a, b) => a.timeValue - b.timeValue);
        const minTime = timeArray.length > 0 ? timeArray[0].timeValue : Date.now();
        const maxTime = timeArray.length > 0 ? timeArray[timeArray.length - 1].timeValue : Date.now();
        const timeRange = maxTime - minTime;
        
        timeArray.forEach((item) => {
            const date = item.timestamp;
            item.name = timeRange <= 10 * 60 * 1000 
                ? `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}:${date.getSeconds().toString().padStart(2, '0')}`
                : `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
            item.fullTime = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            item.date = date.toLocaleDateString();
        });
        
        return timeArray.map(timeItem => {
            const dataPoint = { ...timeItem };
            filteredChartKeys.forEach(key => {
                let closestItem = null;
                let closestDiff = Infinity;
                key.history.forEach(item => {
                    const diff = Math.abs(item.timestamp.getTime() - timeItem.timeValue);
                    if (diff < closestDiff) { closestDiff = diff; closestItem = item; }
                });
                if (closestItem && closestDiff < 30000) dataPoint[key.dataKey] = closestItem.value;
            });
            return dataPoint;
        });
    }, [filteredChartKeys]);

    const minChartWidth = chartData.length <= 20 ? 800 : chartData.length * 20;

    const CustomTooltip = ({ active, payload, label }) => {
        if (active && payload && payload.length) {
            const dataPoint = chartData.find(item => item.name === label);
            if (!dataPoint) return null;
            return (
                <div className="bg-white p-3 border border-gray-300 rounded-lg shadow-lg text-xs min-w-[200px]">
                    <div className="font-bold text-gray-700">{dataPoint.date} - {dataPoint.fullTime}</div>
                    <div className="space-y-1 mt-2 max-h-32 overflow-y-auto">
                        {payload.map((item, index) => (
                            <div key={index} className="flex justify-between">
                                <span className="text-gray-600 truncate mr-2">{item.name}:</span>
                                <span className="font-bold" style={{ color: item.color }}>{item.value}</span>
                            </div>
                        ))}
                    </div>
                </div>
            );
        }
        return null;
    };

    return (
        <Card className="h-full flex flex-col p-4">
            <div className="flex justify-between items-center mb-2">
                <h4 className="text-sm font-semibold text-gray-700 truncate">Multi Grafik</h4>
                <select value={timeFilter} onChange={(e) => setTimeFilter(e.target.value)} className="border rounded text-xs px-2 py-1 bg-white">
                    <option value="realtime">10 Menit</option>
                    <option value="30min">30 Menit</option>
                    <option value="1hour">1 Jam</option>
                </select>
            </div>
            <div className="flex-grow relative min-h-0">
                {chartData.length > 0 ? (
                    <div className="w-full h-full overflow-x-auto">
                        <div style={{ minWidth: `${minChartWidth}px`, height: '90%' }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={chartData}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                                    <XAxis dataKey="name" stroke="#6b7280" tick={{ fontSize: 10 }} />
                                    <YAxis stroke="#6b7280" tick={{ fontSize: 10 }} />
                                    <Tooltip content={<CustomTooltip />} />
                                    {filteredChartKeys.slice(0, 8).map(key => (
                                        <Line key={key.dataKey} type="monotone" dataKey={key.dataKey} stroke={key.color} strokeWidth={1.5} dot={false} name={key.name} connectNulls />
                                    ))}
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                ) : (
                    <div className="flex items-center justify-center h-full text-gray-400 text-xs">Belum ada data riwayat</div>
                )}
            </div>
        </Card>
    );
};

// --- END: MultiChartWidget Baru ---

// --- START: StatusBarChartWidget Fix - Diubah menjadi Horizontal Timeline - DIPERBAIKI SEDERHANA ---

// const StatusBarChartWidget = ({ hosts, oids, oidData, history, isMonitoring }) => {
    
//     // 1. Kumpulkan semua data historis Status (0/1)
//     const chartKeys = useMemo(() => {
//         return hosts.flatMap(host => 
//             oids.map(oid => ({
//                 dataKey: `${host.id}_${oid.id}`,
//                 name: `${host.name} / ${oid.name}`,
//                 color: getRandomColor(),
//                 hostId: host.id,
//                 oidId: oid.id,
//                 history: history[host.id]?.[oid.id] || []
//             }))
//         ).filter(item => item.history.length > 0);
//     }, [hosts, oids, history]);

//     // 2. Transposisi data untuk Recharts (membuat array objek)
//     const chartData = useMemo(() => {
//         if (chartKeys.length === 0) return [];
        
//         const maxLen = Math.max(...chartKeys.map(k => k.history.length));
        
//         const data = Array.from({ length: maxLen }, (_, index) => ({
//             name: `T${index + 1}`
//         }));

//         chartKeys.forEach(key => {
//             key.history.forEach((value, index) => {
//                 data[index][key.dataKey] = value;
//             });
//         });

//         return data;
//     }, [chartKeys]);

//     const title = `Multi Status History: ${oids.length} OID x ${hosts.length} Host`;
//     const host = hosts;
//     const oid = oids;

//     // Custom Tooltip untuk menampilkan status UP/DOWN
//     const CustomStatusTooltip = ({ active, payload, label }) => {
//         if (active && payload && payload.length) {
//             return (
//                 <div className="bg-white p-2 border border-gray-300 rounded shadow-md text-sm">
//                     <p className="font-bold text-gray-700">{`Time Slice: ${label}`}</p>
//                     {payload.map((item, index) => (
//                         <p key={index} style={{ color: item.stroke }} className="mt-1">
//                             {item.name}: 
//                             <span className="font-semibold ml-1">
//                                 {item.value === 1 ? 'UP (1)' : 'DOWN (0)'} 
//                             </span>
//                         </p>
//                     ))}
//                 </div>
//             );
//         }
//         return null;
//     };

//     return (
//         <WidgetWrapper host={host} oid={oid} oidData={oidData} isMonitoring={isMonitoring}>
//             <Card className="h-full flex flex-col p-4">
//                 <h4 className="text-lg font-semibold text-gray-700 mb-4 truncate">{title}</h4>
//                 {chartData.length > 0 ? (
//                     // PERBAIKAN SEDERHANA: Container dengan dimensi fixed
//                     <div className="w-full h-64">
//                         <ResponsiveContainer width="100%" height="100%">
//                             <LineChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
//                                 <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
//                                 <YAxis 
//                                     domain={[0, 1]} 
//                                     ticks={[0, 1]}
//                                     tickFormatter={(tick) => (tick === 1 ? 'UP' : 'DOWN')}
//                                     stroke="#6b7280"
//                                 />
//                                 <XAxis dataKey="name" stroke="#6b7280" />
//                                 <Tooltip content={<CustomStatusTooltip />} />
//                                 <Legend wrapperStyle={{ paddingTop: '10px' }} />
                                
//                                 {chartKeys.map(key => (
//                                     <Line 
//                                         key={key.dataKey}
//                                         type="stepAfter" 
//                                         dataKey={key.dataKey} 
//                                         stroke={key.color} 
//                                         strokeWidth={3} 
//                                         dot={false} 
//                                         name={key.name}
//                                     />
//                                 ))}
//                             </LineChart>
//                         </ResponsiveContainer>
//                     </div>
//                 ) : (
//                     <div className="flex-grow flex items-center justify-center text-gray-500">
//                         Belum ada data historis status yang terkumpul.
//                     </div>
//                 )}
//             </Card>
//         </WidgetWrapper>
//     );
// };

// PERBAIKAN SEDERHANA: Versi lebih sederhana tanpa opsi filter waktu, hanya menampilkan data riwayat yang ada (tanpa filter waktu) dan dengan tampilan yang lebih ringkas.
const StatusBarChartWidget = ({ hosts, oids, oidData, history, isMonitoring }) => {
    // AMAN: Proteksi awal dari data kosong
    if (!hosts || hosts.length === 0 || !oids || oids.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center h-full text-gray-400 p-4 bg-gray-50 rounded-xl border border-dashed text-xs">
                <TrendingUp className="w-8 h-8 mb-2 opacity-50" />
                <span>Tidak ada status alat di lokasi ini</span>
            </div>
        );
    }

    const chartKeys = useMemo(() => {
        return hosts.flatMap(host => 
            oids.map(oid => ({
                dataKey: `${host.id}_${oid.id}`,
                name: `${host.name} / ${oid.name}`,
                color: getRandomColor(),
                history: history[host.id]?.[oid.id] || []
            }))
        ).filter(item => item.history.length > 0);
    }, [hosts, oids, history]);

    const chartData = useMemo(() => {
        if (chartKeys.length === 0) return [];
        const maxLen = Math.max(...chartKeys.map(k => k.history.length));
        const data = Array.from({ length: maxLen }, (_, index) => ({ name: `T${index + 1}` }));

        chartKeys.forEach(key => {
            key.history.forEach((value, index) => {
                data[index][key.dataKey] = value;
            });
        });
        return data;
    }, [chartKeys]);

    return (
        <Card className="h-full flex flex-col p-4">
            <h4 className="text-sm font-semibold text-gray-700 mb-2 truncate">Timeline Riwayat Multi Status</h4>
            <div className="flex-grow w-full h-full min-h-0">
                {chartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="90%">
                        <LineChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
                            <YAxis domain={[0, 1]} ticks={[0, 1]} tickFormatter={(t) => (t === 1 ? 'UP' : 'DOWN')} stroke="#6b7280" tick={{ fontSize: 10 }} />
                            <XAxis dataKey="name" stroke="#6b7280" tick={{ fontSize: 10 }} />
                            <Tooltip formatter={(value) => (value === 1 ? 'UP (1)' : 'DOWN (0)')} />
                            {chartKeys.map(key => (
                                <Line key={key.dataKey} type="stepAfter" dataKey={key.dataKey} stroke={key.color} strokeWidth={2.5} dot={false} name={key.name} />
                            ))}
                        </LineChart>
                    </ResponsiveContainer>
                ) : (
                    <div className="flex items-center justify-center h-full text-gray-400 text-xs">Belum ada log data biner</div>
                )}
            </div>
        </Card>
    );
};

// --- END: StatusBarChartWidget Fix ---


// --- END: StatusBarChartWidget Fix ---


// Widget Tabel Data (Mendukung Multi-Host & Multi-OID) - DIPERBAIKI
// Widget Tabel Data - PERBAIKAN SIMPLE
const TableWidget = ({ hosts, oids, oidData, isMonitoring }) => {
    const tableData = hosts.flatMap(host => 
        oids.map(oid => {
            const currentValue = oidData[host.id]?.[oid.id];
            
            // PERBAIKAN SIMPLE: Handle nilai 0
            let displayValue = 'N/A';
            let isError = true;
            
            if (currentValue !== undefined && currentValue !== null) {
                if (typeof currentValue === 'string') {
                    if (currentValue.includes('Error') || 
                        currentValue.includes('Not Found') || 
                        currentValue.includes('Timeout') || 
                        currentValue.includes('N/A')) {
                        displayValue = currentValue;
                        isError = true;
                    } else {
                        // Coba parse sebagai angka
                        const parsed = parseFloat(currentValue);
                        if (!isNaN(parsed)) {
                            displayValue = parsed;
                            isError = false;
                        } else {
                            displayValue = currentValue;
                            isError = false;
                        }
                    }
                } else if (typeof currentValue === 'number') {
                    displayValue = currentValue;
                    isError = false;
                }
            }
            
            return {
                hostName: host.name,
                oidName: oid.name,
                unit: oid.unit,
                currentValue: displayValue,
                isError: isError,
                hostId: host.id,
                oidId: oid.id
            };
        })
    );
    
    const title = `Multi Data: ${oids.length} OID x ${hosts.length} Host`;

    return (
        <WidgetWrapper host={hosts} oid={oids} oidData={oidData} isMonitoring={isMonitoring}>
            <Card className="h-full flex flex-col p-4">
                <h4 className="text-lg font-semibold text-gray-700 mb-4 truncate">{title} (Tabel Nilai)</h4>
                <div className="border border-gray-200 rounded-lg overflow-auto flex-grow">
                    <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50 sticky top-0">
                            <tr>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Host</th>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">OID</th>
                                <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Nilai Saat Ini</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {tableData.map((item, index) => (
                                <tr key={`${item.hostId}-${item.oidId}-${index}`}>
                                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">{item.hostName}</td>
                                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">{item.oidName}</td>
                                    <td className="px-4 py-3 whitespace-nowrap text-sm font-bold text-right">
                                        <span className={item.isError ? 'text-red-500' : 'text-indigo-600'}>
                                            {item.currentValue} {item.unit}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                            {tableData.length === 0 && (
                                 <tr><td colSpan="3" className="text-center py-4 text-gray-500">Tidak ada data Host/OID terpilih.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>
        </WidgetWrapper>
    );
};


// Widget Tabel Data Status - VERSI SUPER SIMPLE
const StatusTableWidget = ({ hosts, oids, oidData, isMonitoring }) => {
    const tableData = hosts.flatMap(host => 
        oids.map(oid => {
            const value = oidData[host.id]?.[oid.id];
            
            // LOGIKA SUPER SIMPLE:
            // HANYA "1" = UP, lainnya = DOWN
            const isUp = value === "1" || value === 1;
            
            return {
                hostName: host.name,
                oidName: oid.name, // PERBAIKAN: Mengganti iconLabel dengan oid.name
                status: isUp ? 'UP' : 'DOWN',
                color: isUp ? 'bg-green-500' : 'bg-red-500',
                displayValue: isUp ? "1" : "0",
                hostId: host.id,
                oidId: oid.id
            };
        })
    );
    
    const title = `Multi Status: ${oids.length} OID x ${hosts.length} Host`;

    return (
        <WidgetWrapper host={hosts} oid={oids} oidData={oidData} isMonitoring={isMonitoring}>
            <Card className="h-full flex flex-col p-4">
                <h4 className="text-lg font-semibold text-gray-700 mb-4 truncate">{title}</h4>
                <div className="border border-gray-200 rounded-lg overflow-auto flex-grow">
                    <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50 sticky top-0">
                            <tr>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">Host</th>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">OID</th>
                                <th className="px-4 py-2 text-center text-xs font-medium text-gray-500">Status</th>
                                <th className="px-4 py-2 text-center text-xs font-medium text-gray-500">Nilai</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {tableData.map((item, index) => (
                                <tr key={index} className="hover:bg-gray-50">
                                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">{item.hostName}</td>
                                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">{item.oidName}</td>
                                    <td className="px-4 py-3 whitespace-nowrap text-center">
                                        <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold text-white ${item.color}`}>
                                            {item.status === 'UP' && <Zap className="w-3 h-3 mr-1" />}
                                            {item.status}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 whitespace-nowrap text-sm text-center font-mono">
                                        {item.displayValue}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>
        </WidgetWrapper>
    );
};

const StatusTableWidget2 = ({ hosts, oids, oidData, isMonitoring }) => {
    const tableData = hosts.flatMap(host => 
        oids.map(oid => {
            const value = oidData[host.id]?.[oid.id];
            
            // LOGIKA SUPER SIMPLE:
            // HANYA "1" = UP, lainnya = DOWN
            const isUp = value === "0" || value === 0;
            
            return {
                hostName: host.name,
                oidName: oid.name,
                status: isUp ? 'UP' : 'DOWN',
                color: isUp ? 'bg-green-500' : 'bg-red-500',
                displayValue: isUp ? "1" : "0",
                hostId: host.id,
                oidId: oid.id
            };
        })
    );
    
    const title = `Multi Status: ${oids.length} OID x ${hosts.length} Host`;

    return (
        <WidgetWrapper host={hosts} oid={oids} oidData={oidData} isMonitoring={isMonitoring}>
            <Card className="h-full flex flex-col p-4">
                <h4 className="text-lg font-semibold text-gray-700 mb-4 truncate">{title}</h4>
                <div className="border border-gray-200 rounded-lg overflow-auto flex-grow">
                    <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50 sticky top-0">
                            <tr>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">Host</th>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">OID</th>
                                <th className="px-4 py-2 text-center text-xs font-medium text-gray-500">Status</th>
                                <th className="px-4 py-2 text-center text-xs font-medium text-gray-500">Nilai</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {tableData.map((item, index) => (
                                <tr key={index} className="hover:bg-gray-50">
                                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">{item.hostName}</td>
                                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">{item.oidName}</td>
                                    <td className="px-4 py-3 whitespace-nowrap text-center">
                                        <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold text-white ${item.color}`}>
                                            {item.status === 'UP' && <Zap className="w-3 h-3 mr-1" />}
                                            {item.status}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 whitespace-nowrap text-sm text-center font-mono">
                                        {item.displayValue}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>
        </WidgetWrapper>
    );
};



/**
 * Komponen Peta Interaktif menggunakan Leaflet.
 */
const MapWidget = ({ locations, hosts }) => {
    const mapId = useMemo(() => `map-${generateId()}`, []);
    const mapRef = React.useRef(null); 

    // 1. Load Leaflet CSS and JS
    useEffect(() => {
        if (document.getElementById('leaflet-css')) {
            if (window.L && !mapRef.current) initializeMap();
            return;
        }

        const css = document.createElement('link');
        css.id = 'leaflet-css';
        css.rel = 'stylesheet';
        css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(css);

        const script = document.createElement('script');
        script.id = 'leaflet-js';
        script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
        script.onload = initializeMap;
        document.body.appendChild(script);

        return () => {
            if (mapRef.current) {
                mapRef.current.remove();
                mapRef.current = null;
            }
        };
    }, []); 

    // Fungsi utama untuk inisialisasi/pembaruan peta
    const initializeMap = () => {
        if (typeof window.L === 'undefined' || !document.getElementById(mapId)) {
            return;
        }

        const locationData = locations
            .map(loc => ({
                ...loc,
                hosts: hosts.filter(h => h.locationId === loc.id)
            }))
            .filter(loc => loc.latitude && loc.longitude);

        if (locationData.length === 0) {
            if (mapRef.current) {
                mapRef.current.remove();
                mapRef.current = null;
            }
            return;
        }

        if (mapRef.current) {
            updateMarkers(mapRef.current, locationData);
            return;
        }
        
        try {
            const initialCenter = [locationData[0].latitude, locationData[0].longitude];
            // Tambahkan attributionControl: false agar tidak mengganggu layout
            const mapInstance = window.L.map(mapId, { attributionControl: false }).setView(initialCenter, 5); 
            
            window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 19,
            }).addTo(mapInstance);

            mapRef.current = mapInstance; 
            updateMarkers(mapInstance, locationData);
            
        } catch (error) {
            console.error("DEBUG MAP ERROR: Gagal menginisialisasi peta:", error); 
        }
    };
    
    // Fungsi untuk memperbarui marker (dipanggil saat data berubah)
    const updateMarkers = (mapInstance, locationData) => {
        
        mapInstance.eachLayer(layer => {
            if (layer.options && layer.options.pane === 'markerPane') {
                mapInstance.removeLayer(layer);
            }
        });
        
        let bounds = [];

        // Tambahkan Marker baru
        locationData.forEach(loc => {
            const lat = loc.latitude;
            const lon = loc.longitude;
            
            if (lat && lon) {
                bounds.push([lat, lon]);

                let popupContent = `<div class="font-sans">
                    <h3 class="font-bold text-indigo-600">${loc.name}</h3>
                    <p class="text-xs text-gray-500">${loc.address}</p>
                    <hr class="my-1"/>
                    <p class="font-semibold text-sm">Hosts (${loc.hosts.length}):</p>
                    <ul class="list-disc list-inside text-sm">
                        ${loc.hosts.map(h => `<li class="truncate">${h.name} (${h.ip})</li>`).join('')}
                    </ul>
                </div>`;
                
                const marker = window.L.marker([lat, lon]).addTo(mapInstance);
                marker.bindPopup(popupContent, { maxWidth: 300 });
            }
        });

        // Sesuaikan tampilan peta agar mencakup semua marker
        if (bounds.length > 0) {
            try {
                setTimeout(() => {
                    if (mapRef.current) {
                         mapRef.current.fitBounds(bounds, { padding: [50, 50], maxZoom: 10 });
                    }
                }, 0);
            } catch (e) {
                 console.error("DEBUG MAP ERROR: Gagal menjalankan fitBounds:", e); 
            }
        }
    };


    // 2. Efek untuk menjalankan inisialisasi ketika Leaflet siap DAN data locations/hosts berubah.
    useEffect(() => {
        if (window.L && locations && hosts) {
             initializeMap();
        }
    }, [locations, hosts]); 

    // Tampilan komponen
    const hasValidLocations = locations.filter(loc => loc.latitude && loc.longitude).length > 0;
    
    const [isLeafletLoaded, setIsLeafletLoaded] = useState(false);
    
    useEffect(() => {
        if (window.L) {
            setIsLeafletLoaded(true);
        } else {
            const script = document.getElementById('leaflet-js');
            if (script) {
                script.onload = () => setIsLeafletLoaded(true);
            }
        }
    }, []);


    return (
        <Card className="h-full flex flex-col p-0"> {/* PADDING dihilangkan dari Card */}
            <div className="p-4 border-b border-gray-200">
                <h4 className="text-lg font-semibold text-gray-700 truncate">Peta Lokasi & Host (Leaflet)</h4>
            </div>
            
            {!hasValidLocations ? (
                 <div className="bg-yellow-100 p-4 rounded-b-xl flex-grow flex flex-col justify-center items-center text-yellow-700 border border-dashed border-yellow-300">
                    <Map className="w-10 h-10 mb-2" />
                    <p className="font-semibold text-sm">Tidak Ada Lokasi dengan Koordinat</p>
                    <p className="text-xs text-center">Harap tambahkan Latitude dan Longitude di Master Data Lokasi untuk melihat peta.</p>
                </div>
            ) : (
                <>
                    {/* CSS Kustom untuk peta agar mengambil ruang yang tersisa di dalam Card */}
                    <style>{`
                        .leaflet-container {
                            height: 100%;
                            width: 100%;
                            border-radius: 0 0 0.75rem 0.75rem; /* rounded-b-xl */
                        }
                    `}</style>
                    {/* Div yang akan menjadi container peta */}
                    <div id={mapId} className="flex-grow min-h-0 relative z-0"> 
                         {/* Tampilkan loader jika Leaflet belum dimuat atau peta belum diinisialisasi */}
                         {!isLeafletLoaded || !mapRef.current ? (
                            <div className="absolute inset-0 flex items-center justify-center text-gray-500 bg-gray-50/70 z-10">
                                <Loader2 className="w-6 h-6 animate-spin mr-2" /> Memuat Peta...
                            </div>
                         ) : null}
                    </div>
                </>
            )}
        </Card>
    );
};


// Widget Analisis LLM (Tidak perlu diubah)
const LLMAnalysisWidget = ({ currentData, hosts, oids }) => {
    const [analysis, setAnalysis] = useState('Tekan tombol untuk memulai analisis data...');
    const [isLoading, setIsLoading] = useState(false);

    const dataForLLM = useMemo(() => {
        // Data LLM dikumpulkan berdasarkan OID dan Host yang memonitornya
        return oids.map(oid => {
            const monitoredHostData = oid.monitoredHosts?.map(hostId => {
                const host = hosts.find(h => h.id === hostId);
                const value = currentData[hostId]?.[oid.id] || 0;
                return `${host?.name} (${host?.ip}): ${value} ${oid?.unit}`;
            }).join(', ');
            return `${oid.name} (${oid.oid}): [${monitoredHostData}]`;
        }).filter(line => !line.endsWith('[]')).join(' | ');
    }, [currentData, hosts, oids]);

    const handleAnalyze = async () => {
        if (!dataForLLM) {
            setAnalysis('Tidak ada data Host-OID yang terkonfigurasi untuk dianalisis.');
            return;
        }

        setIsLoading(true);
        setAnalysis('Menganalisis data, mohon tunggu...');
        
        const systemPrompt = "Act as a senior SNMP data analyst. Provide a concise, single-paragraph summary of the current network status and highlight any potential anomalies or hosts requiring attention. Use Indonesian.";
        const userQuery = `Current SNMP data snapshot: ${dataForLLM}`;
        const apiKey = ""
        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`;

        try {
            // PERBAIKAN: Mendefinisikan payload sebelum fetch
            const payload = {
                contents: [{ parts: [{ text: userQuery }] }],
                systemInstruction: {
                    parts: [{ text: systemPrompt }]
                },
                tools: [{ "google_search": {} }], // Opsional untuk grounding
            };

            const response = await exponentialBackoffFetch(apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const result = await response.json();
            const text = result.candidates?.[0]?.content?.parts?.[0]?.text || 'Gagal mendapatkan analisis dari LLM.';
            setAnalysis(text);
        } catch (error) {
            console.error("LLM API Call Error:", error);
            setAnalysis('❌ Gagal terhubung dengan layanan Analisis LLM.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <WidgetWrapper host={hosts} oid={oids} oidData={currentData} isMonitoring={isLoading}>
            <Card className="h-full flex flex-col p-4">
                <h4 className="text-lg font-semibold text-gray-700 mb-4">Analisis Kecerdasan Buatan (LLM)</h4>
                <div className="flex-grow bg-gray-50 p-4 rounded-lg text-sm text-gray-700 italic border border-gray-200 overflow-y-auto">
                    {isLoading ? (
                        <div className="flex items-center space-x-2 text-indigo-600">
                            <Loader2 className="w-5 h-5 animate-spin" />
                            <span>AI sedang memproses...</span>
                        </div>
                    ) : analysis}
                </div>
                <Button onClick={handleAnalyze} disabled={isLoading} className="mt-4 w-full" icon={Cpu}>
                    {isLoading ? 'Menganalisis...' : 'Jalankan Analisis Data'}
                </Button>
            </Card>
        </WidgetWrapper>
    );
};

// --- KOMPONEN BARU: Dropdown Menu Widget ---

const WidgetMenu = ({ widget, onDelete, onEdit, isMenuOpen, setIsMenuOpen }) => {
    const menuRef = React.useRef(null);

    // Tutup menu saat klik di luar
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (menuRef.current && !menuRef.current.contains(event.target)) {
                setIsMenuOpen(false);
            }
        };
        // BUG FIX: Menggunakan event 'click' untuk menutup menu dropdown saat klik di luar
        document.addEventListener("click", handleClickOutside);
        return () => {
            document.removeEventListener("click", handleClickOutside);
        };
    }, [setIsMenuOpen]);

    return (
        <div ref={menuRef} className="absolute top-2 right-2 z-10">
            <Button
                icon={MoreVertical}
                variant="secondary"
                onClick={(e) => {
                    e.stopPropagation();
                    console.log(`DEBUG MENU: Tombol titik tiga diklik untuk widget ID: ${widget.id}`); // DEBUG
                    setIsMenuOpen(prev => !prev);
                }}
                className="p-1.5 h-auto opacity-70 hover:opacity-100 bg-white hover:bg-gray-100 shadow"
                title="Opsi Widget"
            />
            {isMenuOpen && (
                <div 
                    className="absolute right-0 mt-2 w-40 rounded-md shadow-lg bg-white ring-1 ring-black ring-opacity-5 focus:outline-none"
                    // BUG FIX: Menambahkan onClick pada div menu untuk mencegah event propagate ke parent widget
                    onClick={(e) => e.stopPropagation()} 
                >
                    <div className="py-1">
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                console.log(`DEBUG MENU: Edit diklik untuk widget ID: ${widget.id}`); // DEBUG
                                onEdit(widget); 
                                setIsMenuOpen(false);
                            }}
                            className="flex items-center w-full px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-600"
                        >
                            <Edit className="w-4 h-4 mr-2" /> Edit Widget
                        </button>
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                console.log(`DEBUG MENU: Hapus diklik untuk widget ID: ${widget.id}`); // DEBUG
                                onDelete(widget.id);
                                setIsMenuOpen(false);
                            }}
                            className="flex items-center w-full px-4 py-2 text-sm text-red-700 hover:bg-red-50 hover:text-red-700"
                        >
                            <Trash2 className="w-4 h-4 mr-2" /> Hapus Widget
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}


// --- HOOK RESIZABLE CUSTOM ---
/**
 * Hook kustom untuk menambahkan fungsionalitas resizable sederhana ke elemen.
 * @param {object} initialSize - {width: string, height: string}
 * @param {function} onResizeEnd - Callback saat mouse diangkat (menyimpan perubahan)
 * @returns 
 */
const useResizable = (initialSize, onResizeEnd) => {
    const [size, setSize] = useState({ 
        width: initialSize.width || '350px', 
        height: initialSize.height || '320px' 
    });
    const [isResizing, setIsResizing] = useState(false);
    const widgetRef = useRef(null);
    const startPos = useRef({ x: 0, y: 0, initialWidth: 0, initialHeight: 0, handle: '' });
    
    // PENTING: Deklarasikan handleMouseMove dan handleMouseUp terlebih dahulu
    // karena mereka merujuk satu sama lain dan digunakan oleh handleMouseDown
    
    // const handleMouseMove = useCallback((e) => {
    //     if (!isResizing || !widgetRef.current) return;

    //     const dx = e.clientX - startPos.current.x;
    //     const dy = e.clientY - startPos.current.y;
    //     let newWidth = startPos.current.initialWidth;
    //     let newHeight = startPos.current.initialHeight;
        
    //     const handle = startPos.current.handle;
        
    //     // Memperbarui lebar
    //     if (handle.includes('e')) { // Right (East)
    //         newWidth = Math.max(250, startPos.current.initialWidth + dx);
    //     } else if (handle.includes('w')) { // Left (West)
    //          newWidth = Math.max(250, startPos.current.initialWidth - dx);
    //     }
        
    //     // Memperbarui tinggi
    //     if (handle.includes('s')) { // Bottom (South)
    //         newHeight = Math.max(280, startPos.current.initialHeight + dy);
    //     } else if (handle.includes('n')) { // Top (North)
    //          newHeight = Math.max(280, startPos.current.initialHeight - dy);
    //     }

    //     setSize({
    //         width: `${newWidth}px`,
    //         height: `${newHeight}px`,
    //     });

    // }, [isResizing]); // isResizing harus ada di dependency array

    // const handleMouseUp = useCallback(() => {
    //     if (isResizing) {
    //         setIsResizing(false);
    //         onResizeEnd({
    //             width: size.width,
    //             height: size.height,
    //         });
    //         // Hapus event listener global saat selesai resize
    //         document.removeEventListener('mousemove', handleMouseMove);
    //         document.removeEventListener('mouseup', handleMouseUp);
    //     }
    // }, [isResizing, onResizeEnd, size, handleMouseMove]); // Memperbaiki dependency: Hapus handleMouseUp dari dep array-nya sendiri, tapi tambahkan handleMouseMove

    // const handleMouseDown = useCallback((e, handle) => {
    //     e.stopPropagation();
    //     e.preventDefault();
        
    //     setIsResizing(true);
    //     startPos.current = {
    //         x: e.clientX,
    //         y: e.clientY,
    //         initialWidth: widgetRef.current.offsetWidth,
    //         initialHeight: widgetRef.current.offsetHeight,
    //         handle: handle,
    //     };
        
    //     // Tambahkan event listener global saat mulai resize
    //     document.addEventListener('mousemove', handleMouseMove);
    //     document.addEventListener('mouseup', handleMouseUp);
    // }, [handleMouseMove, handleMouseUp]); // handleMouseMove dan handleMouseUp harus ada di sini

    // SUNTIKKAN PERBAIKAN INI di dalam hook useResizable Anda:
    const handleMouseMove = useCallback((e) => {
        if (!startPos.current.handle || !widgetRef.current) return;

        const dx = e.clientX - startPos.current.x;
        const dy = e.clientY - startPos.current.y;
        let newWidth = startPos.current.initialWidth;
        let newHeight = startPos.current.initialHeight;
        
        const handle = startPos.current.handle;
        
        if (handle.includes('e')) { 
            newWidth = Math.max(250, startPos.current.initialWidth + dx);
        }
        if (handle.includes('s')) { 
            newHeight = Math.max(280, startPos.current.initialHeight + dy);
        }

        setSize({
            width: `${newWidth}px`,
            height: `${newHeight}px`,
        });
    }, []);

    const handleMouseUp = useCallback(() => {
        // Hentikan proses resize
        startPos.current.handle = '';
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
        
        // PENTING: Ambil ukuran pixel aktual terakhir langsung dari elemen DOM widget
        if (widgetRef.current) {
            const finalWidth = `${widgetRef.current.offsetWidth}px`;
            const finalHeight = `${widgetRef.current.offsetHeight}px`;
            
            // Picu simpan perubahan ukuran secara permanen ke MongoDB API
            onResizeEnd({
                width: finalWidth,
                height: finalHeight
            });
        }
    }, [handleMouseMove, onResizeEnd]);

    const handleMouseDown = useCallback((e, handle) => {
        e.stopPropagation();
        e.preventDefault();
        
        if (!widgetRef.current) return;
        
        startPos.current = {
            x: e.clientX,
            y: e.clientY,
            initialWidth: widgetRef.current.offsetWidth,
            initialHeight: widgetRef.current.offsetHeight,
            handle: handle,
        };
        
        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);
    }, [handleMouseMove, handleMouseUp]);


    // Cleanup saat unmount
    useEffect(() => {
        return () => {
            // Cleanup harus merujuk fungsi callback yang sama (handleMouseMove, handleMouseUp)
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        };
    }, [handleMouseMove, handleMouseUp]);


    // Komponen pegangan (handle) untuk mengaktifkan resize
    const ResizeHandle = ({ direction }) => {
        // PERUBAHAN: Meningkatkan ukuran area sentuh (width/height 16px) dan menggunakan z-30 untuk memastikan kursor tertangkap
        let className = `absolute bg-transparent hover:bg-indigo-500/50 transition-colors z-30 opacity-0 hover:opacity-100`;
        let cursor = '';
        let sizeStyle = {};
        
        switch (direction) {
            case 'se':
                // Sudut kanan bawah (Area sentuh 16x16)
                className += ' bottom-0 right-0 !cursor-se-resize';
                cursor = 'cursor-se-resize';
                sizeStyle = { width: '16px', height: '16px' }; 
                break;
            case 's':
                 // Tepi bawah (Area sentuh penuh lebar, tinggi 16px)
                 className += ' bottom-0 left-0 right-0 !cursor-s-resize';
                 cursor = 'cursor-s-resize';
                 sizeStyle = { width: '100%', height: '16px' };
                 break;
            case 'e':
                 // Tepi kanan (Area sentuh penuh tinggi, lebar 16px)
                 className += ' top-0 right-0 bottom-0 !cursor-e-resize';
                 cursor = 'cursor-e-resize';
                 sizeStyle = { width: '16px', height: '100%' };
                 break;
            default:
                break;
        }

        return (
            <div 
                className={className}
                style={sizeStyle}
                onMouseDown={(e) => handleMouseDown(e, direction)}
                // Menambahkan style cursor secara eksplisit untuk memastikan kursor berubah
                onMouseEnter={e => e.currentTarget.style.cursor = cursor} 
                onMouseLeave={e => e.currentTarget.style.cursor = 'default'} 
            />
        );
    };

    return { size, widgetRef, ResizeHandle };
};
// --- END: HOOK RESIZABLE CUSTOM ---


// --- KOMPONEN UTAMA DASHBOARD ---

// const DashboardEditor = ({ hosts, oids, locations, addDocument, activeDashboard, updateDocument, currentData, dataHistory, isMonitoring }) => {
//     const [isAddWidgetModalOpen, setIsAddWidgetModalOpen] = useState(false); 
//     const [isEditWidgetModalOpen, setIsEditWidgetModalOpen] = useState(false);
    
//     const [selectedWidgetType, setSelectedWidgetType] = useState('Indicator');
    
//     // PERUBAHAN UTAMA: selectedHostId dan selectedOidId sekarang adalah ARRAY
//     const [selectedHostIds, setSelectedHostIds] = useState([]);
//     const [selectedOidIds, setSelectedOidIds] = useState([]);
    
//     // STATE BARU: Untuk menyimpan kode logika kustom
//     const [customLogicCode, setCustomLogicCode] = useState('');

//     const [editingWidget, setEditingWidget] = useState(null);
//     const [openMenuId, setOpenMenuId] = useState(null); 
    
//     // Tipe widget yang hanya mengizinkan SATU HOST dan SATU OID
//     const singleSelectTypes = ['Indicator', 'Chart'];
//     // Tipe widget yang mengizinkan BANYAK OID dan HANYA SATU HOST (LED Table)
//     const singleHostMultiOidTypes = ['LEDStatusTable', 'LEDChannelTable', 'LEDSelectorTable', 'LEDDiffuserTable']; 
//     // Tipe widget yang mengizinkan BANYAK HOST dan BANYAK OID (Multi-select)
//     const multiSelectTypes = ['Table', 'StatusTable', 'StatusTable2', 'MultiChart', 'StatusBarChart']; 

//     const allMultiSelectTypes = [...singleHostMultiOidTypes, ...multiSelectTypes];


//     const closeAllMenus = useCallback(() => {
//         setOpenMenuId(null);
//     }, []);
    
//     // BUG FIX: Mendeklarasikan isCurrentWidgetMulti di scope komponen utama
//     const isCurrentWidgetMulti = useMemo(() => {
//         const type = isEditWidgetModalOpen ? editingWidget?.type : selectedWidgetType;
//         return allMultiSelectTypes.includes(type);
//     }, [isEditWidgetModalOpen, editingWidget, selectedWidgetType, allMultiSelectTypes]);

    
//     // Handler Edit Widget (dipanggil dari WidgetMenu)
//     const handleEditWidget = (widget) => {
//         console.log("DEBUG EDIT: Memulai edit widget:", widget); // DEBUG
        
//         // 1. Set state untuk mengisi form edit
//         setEditingWidget(widget);
//         setSelectedWidgetType(widget.type);
        
//         // PERUBAHAN: Set state array untuk multi-select dan logic code
//         const isSingleHostMulti = singleHostMultiOidTypes.includes(widget.type);
//         const isMulti = allMultiSelectTypes.includes(widget.type);
        
//         if (isMulti) {
//             // Jika multi-select, gunakan array yang disimpan di widget
//             setSelectedHostIds(widget.hostIds || isSingleHostMulti && widget.hostId ? [widget.hostId] : []);
//             setSelectedOidIds(widget.oidIds || []);
//             setCustomLogicCode(widget.logicCode || ''); // Set logic code
//         } else {
//             // Jika single-select, konversi ke array sementara untuk dropdown
//             setSelectedHostIds(widget.hostId ? [widget.hostId] : []);
//             setSelectedOidIds(widget.oidId ? [widget.oidId] : []);
//             setCustomLogicCode('');
//         }
        
//         // 2. Buka modal edit
//         setIsEditWidgetModalOpen(true);
//         console.log("DEBUG EDIT: Modal edit dibuka."); // DEBUG
//     };

//     // Handler Save Edit Widget
//     const handleSaveEditWidget = (e) => {
//         e.preventDefault();
        
//         if (!editingWidget || !activeDashboard) {
//             console.error("DEBUG SAVE ERROR: Editing widget atau active dashboard tidak ditemukan."); // DEBUG ERROR
//             return;
//         }

//         console.log("DEBUG SAVE: Mencoba menyimpan perubahan widget:", editingWidget.id); // DEBUG

//         const widgetType = editingWidget.type;
//         const isSingleHostMulti = singleHostMultiOidTypes.includes(widgetType);
//         const isMulti = allMultiSelectTypes.includes(widgetType);

//         const hostsSelected = selectedHostIds.length;
//         const oidsSelected = selectedOidIds.length;

//         // Validasi berdasarkan tipe widget
//         if (isSingleHostMulti) { // LEDStatusTable, LEDChannelTable, LEDSelectorTable, atau LEDDiffuserTable
//             if (hostsSelected !== 1 || oidsSelected === 0 || !customLogicCode) {
//                  console.error(`DEBUG SAVE ERROR: Widget ${widgetType} memerlukan tepat 1 Host, minimal 1 OID, dan Kode Logika.`);
//                  return;
//             }
//         } else if (isMulti) { // MultiHostMultiOid (Chart, Table)
//             if (hostsSelected === 0 || oidsSelected === 0) {
//                  console.error("DEBUG SAVE ERROR: Widget multi-select memerlukan minimal 1 Host dan 1 OID.");
//                  return;
//             }
//         } else {
//             // Single select validation (Indicator, Chart)
//             if (hostsSelected !== 1 || oidsSelected !== 1) {
//                  console.error("DEBUG SAVE ERROR: Widget single-select (Indicator/Chart) memerlukan tepat 1 Host dan 1 OID.");
//                  return;
//             }
//         }

//         const updatedWidget = {
//             id: editingWidget.id, 
//             type: widgetType,
//             // Simpan ukuran yang sudah ada
//             width: editingWidget.width,
//             height: editingWidget.height,
//             // Perubahan untuk SingleHostMultiOidTypes
//             hostId: isMulti && !isSingleHostMulti ? undefined : selectedHostIds[0],
//             oidId: isMulti ? undefined : selectedOidIds[0],
//             hostIds: isMulti && !isSingleHostMulti ? selectedHostIds : undefined,
//             oidIds: isMulti ? selectedOidIds : undefined,
//             logicCode: isSingleHostMulti ? customLogicCode : undefined, // Simpan logicCode
//         };
        
//         console.log("DEBUG SAVE: Data widget yang diperbarui:", updatedWidget); // DEBUG

//         const newWidgets = activeDashboard.widgets.map(w => 
//             w.id === updatedWidget.id ? updatedWidget : w
//         );

//         updateDocument('dashboards', activeDashboard.id, { widgets: newWidgets });
        
//         console.log("DEBUG SAVE: Permintaan update dikirim."); // DEBUG

//         setIsEditWidgetModalOpen(false);
//         setEditingWidget(null);
//     };
    
//     // Handler Update Ukuran Widget (BARU)
//     const handleResizeWidget = useCallback((widgetId, newSize) => {
//         console.log(`DEBUG RESIZE: Menyimpan ukuran baru untuk widget ID ${widgetId}:`, newSize); // DEBUG

//         if (!activeDashboard) {
//             console.error("DEBUG RESIZE ERROR: Active dashboard tidak ditemukan.");
//             return;
//         }

//         const newWidgets = activeDashboard.widgets.map(w => 
//             w.id === widgetId ? { ...w, ...newSize } : w
//         );

//         // Langsung update ke DB. Gunakan debounce di masa depan jika perlu mengurangi panggilan DB.
//         updateDocument('dashboards', activeDashboard.id, { widgets: newWidgets });

//     }, [activeDashboard, updateDocument]);


//     // Handler Delete Widget (dipanggil dari WidgetMenu)
//     const handleDeleteWidget = (widgetId) => {
//         console.log("DEBUG DELETE: Mencoba menghapus widget ID:", widgetId); // DEBUG
        
//         if (!activeDashboard) {
//             console.error("DEBUG DELETE ERROR: Active dashboard tidak ditemukan."); // DEBUG ERROR
//             return;
//         }

//         const confirmed = window.confirm(`Yakin ingin menghapus widget ID ${widgetId} dari dashboard?`);
//         if (confirmed) {
//             const newWidgets = activeDashboard.widgets.filter(w => w.id !== widgetId);
            
//             updateDocument('dashboards', activeDashboard.id, { widgets: newWidgets });
            
//             console.log("DEBUG DELETE: Permintaan delete dikirim untuk widget ID:", widgetId); // DEBUG
//         }
//     };


//     const renderWidget = useCallback((widget) => {
        
//         const isSingleHostMulti = singleHostMultiOidTypes.includes(widget.type);
//         const isMulti = allMultiSelectTypes.includes(widget.type);
        
//         // Ambil data Host/OID yang relevan
//         let widgetHosts = [];
//         let widgetOids = [];

//         if (isMulti) {
//             // Jika SingleHostMultiOid, Host diambil dari hostId
//             const hostId = isSingleHostMulti ? widget.hostId : (widget.hostIds || []);
            
//             if (isSingleHostMulti) {
//                  const host = hosts.find(h => h.id === hostId);
//                  if (host) widgetHosts.push(host);
//             } else {
//                 widgetHosts = (widget.hostIds || []).map(id => hosts.find(h => h.id === id)).filter(Boolean);
//             }
            
//             widgetOids = (widget.oidIds || []).map(id => oids.find(o => o.id === id)).filter(Boolean);

//         } else {
//             // Single select logic
//             const host = hosts.find(h => h.id === widget.hostId);
//             const oid = oids.find(o => o.id === widget.oidId);
//             if (host) widgetHosts.push(host);
//             if (oid) widgetOids.push(oid);
//         }

//         const host = widgetHosts.length > 0 ? widgetHosts[0] : null;
//         const oid = widgetOids.length > 0 ? widgetOids[0] : null;
        
//         // Check untuk widget single-select (biarkan widget multi-select tampil meskipun kosong untuk memudahkan konfigurasi)
//         const isDataWidget = singleSelectTypes.includes(widget.type);
        
//         // --- START OF RESIZABLE HOOK INTEGRATION ---
//         const initialSize = { 
//             width: widget.width || (widget.type === 'Map' || widget.type === 'LLM_Analysis' ? '700px' : '350px'),
//             height: widget.height || '320px', 
//         };
        
//         // Call useResizable hook
//         const { size, widgetRef, ResizeHandle } = useResizable(initialSize, (newSize) => {
//             handleResizeWidget(widget.id, newSize);
//         });

//         const componentToRender = () => {
//             // Perbaikan BUG: Logika ini sekarang hanya menentukan konten utama (widget itu sendiri atau pesan error).
//             // WidgetMenu (titik tiga) dirender SETELAH ini, di luar fungsi ini, memastikan selalu terlihat.
            
//             if (isDataWidget && (!host || !oid)) {
//                  return <div className="p-4 bg-red-100 text-red-700 rounded-xl flex items-center justify-center h-full">Host atau OID tidak ditemukan (ID hilang)!</div>;
//             }
            
//             const commonProps = {
//                 // Untuk widget single, kirim object Host/OID. Untuk multi, kirim array.
//                 host: isMulti && !isSingleHostMulti ? widgetHosts : host,
//                 oid: isMulti && !isSingleHostMulti ? widgetOids : oid,
//                 hostName: host?.name || 'Global',
//                 oidName: oid?.name || 'Global',
//                 unit: oid?.unit || '',
//                 oidData: currentData, 
//                 history: dataHistory,
//                 isMonitoring: isMonitoring 
//             };

//             switch (widget.type) {
//                 case 'Indicator':
//                     return <IndicatorWidget {...commonProps} />;
//                 case 'Chart':
//                     return <ChartWidget {...commonProps} />;
//                 case 'MultiChart': 
//                     return <MultiChartWidget hosts={widgetHosts} oids={widgetOids} oidData={currentData} history={dataHistory} isMonitoring={isMonitoring} />;
//                 case 'StatusBarChart': 
//                     return <StatusBarChartWidget hosts={widgetHosts} oids={widgetOids} oidData={currentData} history={dataHistory} isMonitoring={isMonitoring} />;
//                 case 'Table':
//                     return <TableWidget hosts={widgetHosts} oids={widgetOids} oidData={currentData} isMonitoring={isMonitoring} />;
//                 case 'StatusTable': 
//                     return <StatusTableWidget hosts={widgetHosts} oids={widgetOids} oidData={currentData} isMonitoring={isMonitoring} />;
//                 case 'StatusTable2': 
//                     return <StatusTableWidget2 hosts={widgetHosts} oids={widgetOids} oidData={currentData} isMonitoring={isMonitoring} />;
//                 case 'LEDStatusTable': 
//                      return <LEDStatusTableWidget hosts={widgetHosts} oids={widgetOids} oidData={currentData} isMonitoring={isMonitoring} widget={widget} />;
//                 case 'LEDChannelTable': 
//                      return <LEDChannelTableWidget hosts={widgetHosts} oids={widgetOids} oidData={currentData} isMonitoring={isMonitoring} widget={widget} />;
//                 case 'LEDSelectorTable': 
//                      return <LEDSelectorTableWidget hosts={widgetHosts} oids={widgetOids} oidData={currentData} isMonitoring={isMonitoring} widget={widget} />;
//                 case 'LEDDiffuserTable': 
//                      return <LEDDiffuserTableWidget hosts={widgetHosts} oids={widgetOids} oidData={currentData} isMonitoring={isMonitoring} widget={widget} />;
//                 case 'Map':
//                     // Map widget membutuhkan tinggi mutlak
//                     return <MapWidget locations={locations} hosts={hosts} />;
//                 case 'LLM_Analysis':
//                     return <LLMAnalysisWidget currentData={currentData} hosts={hosts} oids={oids} />;
//                 case 'LEDOutputGrid':
//                     return <LEDOutputGridWidget hosts={widgetHosts} oids={widgetOids} oidData={currentData} isMonitoring={isMonitoring} widget={widget} />;
//                 default:
//                     return <div className="p-4 bg-yellow-100 text-yellow-700 rounded-xl">Widget Tipe Tidak Dikenal</div>;
//             }
//         };
//         // --- END OF RESIZABLE HOOK INTEGRATION ---


//         return (
//             <div 
//                 key={widget.id} 
//                 ref={widgetRef}
//                 className="relative shadow-xl rounded-xl bg-white transition-shadow duration-300 hover:shadow-2xl"
//                 style={{ width: size.width, height: size.height, minWidth: '250px', minHeight: '280px' }} // Terapkan ukuran dinamis
//             >
//                 {/* Memanggil fungsi baru untuk merender komponen atau pesan error */}
//                 <div className="w-full h-full">
//                     {componentToRender()} 
//                 </div>

//                 {/* Resize Handle - Hanya untuk widget yang bukan Map atau LLM */}
//                 {widget.type !== 'Map' && widget.type !== 'LLM_Analysis' && (
//                     <>
//                         <ResizeHandle direction="s" />
//                         <ResizeHandle direction="e" />
//                         <ResizeHandle direction="se" />
//                     </>
//                 )}

//                 <WidgetMenu 
//                     widget={widget}
//                     onDelete={handleDeleteWidget}
//                     onEdit={handleEditWidget}
//                     isMenuOpen={openMenuId === widget.id}
//                     setIsMenuOpen={(isOpen) => setOpenMenuId(isOpen ? widget.id : null)}
//                 />
//             </div>
//         );
//     }, [hosts, oids, locations, handleResizeWidget, currentData, dataHistory, isMonitoring, openMenuId, handleEditWidget, handleDeleteWidget, allMultiSelectTypes, singleHostMultiOidTypes]);

//     const widgetOptions = [
//         { label: 'Indikator Nyala/Mati (Single)', value: 'Indicator', icon: Zap },
//         { label: 'Grafik/Chart (Single)', value: 'Chart', icon: TrendingUp },
//         { label: 'Grafik/Chart (Multi Nilai)', value: 'MultiChart', icon: TrendingUp }, 
//         { label: 'Grafik/Chart (Multi Status)', value: 'StatusBarChart', icon: TrendingUp }, 
//         { label: 'Tabel Data (Multi Nilai)', value: 'Table', icon: Table },
//         { label: 'Tabel Data (Multi Status)', value: 'StatusTable', icon: Table }, 
//         { label: 'Tabel Data (Multi Status - R)', value: 'StatusTable2', icon: Table },
//         { label: 'LED PTT/SQ/ACT (Logic Kustom)', value: 'LEDStatusTable', icon: Code },
//         { label: 'LED Channel 1-5 (V24 Logic)', value: 'LEDChannelTable', icon: Code }, 
//         { label: 'LED Selector 1-4 (RS232 Logic)', value: 'LEDSelectorTable', icon: Code },
//         { label: 'LED Diffuser 5CH + Bypass (Logic)', value: 'LEDDiffuserTable', icon: Code }, // WIDGET BARU
//         { label: 'Peta Lokasi Host', value: 'Map', icon: Map },
//         { label: 'Analisis AI (LLM)', value: 'LLM_Analysis', icon: Cpu },
//         { label: 'V.24 SELECTOR 5CH', value: 'LEDOutputGrid', icon: Code },
//     ];
    
//     // OID yang tersedia untuk dipilih di dashboard harus yang dipantau oleh minimal 1 host
//     const availableOids = useMemo(() => {
//         const validOids = oids.filter(oid => oid.monitoredHosts && oid.monitoredHosts.length > 0);
        
//         return validOids.map(oid => ({ label: oid.name, value: oid.id }));
//     }, [oids]);

//     // Host yang tersedia untuk dipilih harus memantau OID yang dipilih (atau semua host jika belum ada OID)
//     const availableHosts = useMemo(() => {
//         // Logika multi-select: Kita harus menampilkan SEMUA host jika OID tidak dipilih, 
//         // atau host yang memonitor SETIDAKNYA SATU dari OID yang dipilih.
        
//         const targetOidIds = isEditWidgetModalOpen || isAddWidgetModalOpen ? selectedOidIds : [];

//         if (targetOidIds.length === 0) {
//             // Tampilkan semua host jika tidak ada OID yang dipilih
//             return hosts.map(h => ({ label: h.name, value: h.id }));
//         }
        
//         const monitoredHostIds = new Set();
//         oids.forEach(oid => {
//             if (targetOidIds.includes(oid.id)) {
//                 (oid.monitoredHosts || []).forEach(hostId => monitoredHostIds.add(hostId));
//             }
//         });

//         // Filter host yang memonitor setidaknya satu OID yang dipilih
//         const filteredHosts = hosts.filter(h => monitoredHostIds.has(h.id));
            
//         return filteredHosts.map(h => ({ label: h.name, value: h.id }));
        
//     }, [selectedOidIds, hosts, oids, isEditWidgetModalOpen, isAddWidgetModalOpen]);

//     // Default Logic untuk LED V24 Selector (5 Channel)
//     const defaultChannelLogicCode = 
// `// VARIABEL: c1, c2, c3, ... (sesuai urutan OID yang dipilih)
// // GUNAKAN: true/false untuk status LED A (Merah) dan LED B (Kuning)
// // Output harus memiliki kunci Ch1, Ch2, Ch3, Ch4, Ch5.

// // Contoh Logika (Asumsi c1 adalah OID untuk Channel 1 status A/B, c2 untuk Channel 2, dst.)

// const val1 = parseFloat(c1) || 0;
// const val2 = parseFloat(c2) || 0;
// const val3 = parseFloat(c3) || 0;
// const val4 = parseFloat(c4) || 0;
// const val5 = parseFloat(c5) || 0; 

// return {
//     Ch1: { A: val1 === 1, B: val1 === 2 },
//     Ch2: { A: val2 === 1, B: val2 === 2 },
//     Ch3: { A: val3 === 1, B: val3 === 2 },
//     Ch4: { A: val4 === 1, B: val4 === 2 },
//     Ch5: { A: val5 === 1, B: val5 === 2 },
// };`;

//     // Default Logic untuk LED RS232 AFTN Selector (4 Channel)
//     const defaultSelectorLogicCode = 
// `// VARIABEL: c1, c2, c3, ... (sesuai urutan OID yang dipilih)
// // GUNAKAN: true/false untuk status LED A (Merah) dan LED B (Kuning)
// // Output harus memiliki kunci Ch1, Ch2, Ch3, Ch4.

// // Contoh Logika: Asumsikan c1 menyimpan status bitmask 8-bit.

// const statusMask = parseInt(c1) || 0; // OID tunggal untuk semua status 8 LED

// // Fungsi untuk memeriksa bit ke-n
// const isBitSet = (value, bit) => (value & (1 << bit)) !== 0;

// return {
//     // LED A: Bit 0, 1, 2, 3 (Channel 1-4)
//     // LED B: Bit 4, 5, 6, 7 (Channel 1-4)
//     Ch1: { A: isBitSet(statusMask, 0), B: isBitSet(statusMask, 4) },
//     Ch2: { A: isBitSet(statusMask, 1), B: isBitSet(statusMask, 5) },
//     Ch3: { A: isBitSet(statusMask, 2), B: isBitSet(statusMask, 6) },
//     Ch4: { A: isBitSet(statusMask, 3), B: isBitSet(statusMask, 7) },
// };
// /*
// // Atau, jika menggunakan 4 OID berbeda (c1-c4), satu OID per channel (1=A, 2=B, 0=OFF)
// const val1 = parseFloat(c1) || 0; 
// const val2 = parseFloat(c2) || 0; 
// const val3 = parseFloat(c3) || 0; 
// const val4 = parseFloat(c4) || 0; 

// return {
//     Ch1: { A: val1 === 1, B: val1 === 2 },
//     Ch2: { A: val2 === 1, B: val2 === 2 },
//     Ch3: { A: val3 === 1, B: val3 === 2 },
//     Ch4: { A: val4 === 1, B: val4 === 2 },
// };
// */`;

//     // Default Logic untuk V24 Diffuser 5CH + Bypass
//     const defaultDiffuserLogicCode = 
// `// VARIABEL: c1, c2, c3, c4, c5, c6 (6 OID diharapkan)
// // GUNAKAN: true/false untuk status ON/OFF
// // Output harus memiliki kunci Ch1, Ch2, Ch3, Ch4, Ch5, dan Bypass.

// // Asumsi: Setiap OID (c1-c6) adalah status biner untuk 6 LED (1=ON, 0=OFF).
// // c1=CH1, c2=CH2, c3=CH3, c4=CH4, c5=CH5, c6=Bypass

// const val1 = parseFloat(c1) || 0; // OID Channel 1
// const val2 = parseFloat(c2) || 0; // OID Channel 2
// const val3 = parseFloat(c3) || 0; // OID Channel 3
// const val4 = parseFloat(c4) || 0; // OID Channel 4
// const val5 = parseFloat(c5) || 0; // OID Channel 5
// const val6 = parseFloat(c6) || 0; // OID Bypass

// return {
//     Ch1: val1 === 1,
//     Ch2: val2 === 1,
//     Ch3: val3 === 1,
//     Ch4: val4 === 1,
//     Ch5: val5 === 1,
//     Bypass: val6 === 1,
// };`;


//     const handleAddWidget = (e) => {
//         e.preventDefault();
//         console.log("DEBUG ADD: Mencoba menambah widget baru."); // DEBUG
        
//         const isSingleHostMulti = singleHostMultiOidTypes.includes(selectedWidgetType);
//         const isMulti = allMultiSelectTypes.includes(selectedWidgetType);
        
//         // Validasi SingleHostMulti (LEDStatusTable / LEDChannelTable / LEDSelectorTable / LEDDiffuserTable)
//         if (isSingleHostMulti) {
//             if (selectedHostIds.length !== 1 || selectedOidIds.length === 0 || !customLogicCode) {
//                  console.error(`DEBUG ADD ERROR: Widget ${selectedWidgetType} memerlukan tepat 1 Host, minimal 1 OID, dan Kode Logika.`);
//                  return;
//             }
//         }
//         // Validasi MultiHostMultiOid
//         else if (isMulti) {
//             if (selectedHostIds.length === 0 || selectedOidIds.length === 0) {
//                  console.error("DEBUG ADD ERROR: Widget multi-select memerlukan minimal 1 Host dan 1 OID.");
//                  return;
//             }
//         }
//         // Validasi Single-select
//         else if (singleSelectTypes.includes(selectedWidgetType)) {
//              if (selectedHostIds.length !== 1 || selectedOidIds.length !== 1) {
//                  console.error("DEBUG ADD ERROR: Widget single-select memerlukan tepat 1 Host dan 1 OID.");
//                  return;
//             }
//         }
        
//         // Tentukan ukuran default saat menambahkan widget baru (BARU)
//         let defaultWidth = '350px';
//         let defaultHeight = '320px';
//         if (selectedWidgetType === 'Map' || selectedWidgetType === 'LLM_Analysis') {
//             defaultWidth = '700px'; 
//         }

//         const newWidget = {
//             id: generateId(),
//             type: selectedWidgetType,
//             width: defaultWidth, // Simpan ukuran default
//             height: defaultHeight, // Simpan ukuran default
//             // Simpan sebagai array (multi) atau elemen tunggal (single)
//             hostId: isMulti && !isSingleHostMulti ? undefined : selectedHostIds[0],
//             oidId: isMulti ? undefined : selectedOidIds[0],
//             hostIds: isMulti && !isSingleHostMulti ? selectedHostIds : undefined,
//             oidIds: isMulti ? selectedOidIds : undefined,
//             logicCode: isSingleHostMulti ? customLogicCode : undefined,
//         };
        
//         console.log("DEBUG ADD: Widget baru dibuat:", newWidget); // DEBUG

//         if (activeDashboard) {
//             const newWidgets = [...(activeDashboard.widgets || []), newWidget];
//             updateDocument('dashboards', activeDashboard.id, { widgets: newWidgets });
//             console.log("DEBUG ADD: Dashboard diperbarui dengan widget baru."); // DEBUG
//         } else {
//             addDocument('dashboards', {
//                 name: 'Dashboard Baru',
//                 widgets: [newWidget],
//                 isPublic: false
//             });
//              console.log("DEBUG ADD: Dashboard baru dibuat dengan widget."); // DEBUG
//         }

//         setSelectedHostIds([]);
//         setSelectedOidIds([]);
//         setCustomLogicCode('');
//         setSelectedWidgetType('Indicator'); // Reset type
//         setIsAddWidgetModalOpen(false); 
//     };
    
//     // Logika untuk menampilkan Host Select yang berbeda pada LEDStatusTable
//     const renderHostSelect = (isEditMode) => {
//         const currentType = isEditMode ? editingWidget?.type : selectedWidgetType;
//         const isSingleHost = singleHostMultiOidTypes.includes(currentType);
//         const hostValue = selectedHostIds[0] || '';
//         const hostOnChange = e => setSelectedHostIds(e.target.value ? [e.target.value] : []);
//         const hostDisabled = selectedOidIds.length === 0 || availableHosts.length === 0;

//         if (isSingleHost) {
//             // LEDStatusTable, LEDChannelTable, LEDSelectorTable, dan LEDDiffuserTable selalu Single Host, tampilkan semua host
//             return (
//                 <Select 
//                     label="Pilih Host (Single)" 
//                     value={hostValue}
//                     onChange={hostOnChange} 
//                     options={[
//                         { label: '--- Pilih Host ---', value: '', disabled: true },
//                         ...hosts.map(h => ({ label: h.name, value: h.id })) 
//                     ]} 
//                     required 
//                     disabled={availableHosts.length === 0}
//                 />
//             );
//         } else if (singleSelectTypes.includes(currentType)) {
//             return (
//                  <Select 
//                     label="Pilih Host (Single)" 
//                     value={hostValue}
//                     onChange={hostOnChange} 
//                     options={[
//                         { label: '--- Pilih Host ---', value: '', disabled: true },
//                         ...availableHosts
//                     ]} 
//                     required 
//                     disabled={hostDisabled} 
//                 />
//             );
//         } else if (multiSelectTypes.includes(currentType)) {
//             return (
//                  <MultiSelect 
//                     label="Pilih Host (Multi - Shift/Ctrl + Klik)" 
//                     selectedValues={selectedHostIds} 
//                     onChange={setSelectedHostIds} 
//                     options={availableHosts} 
//                     required 
//                     size={4}
//                     disabled={hostDisabled} 
//                 />
//             );
//         }
//         return null; // Tipe lain
//     };


//     // Logika untuk menampilkan OID Select yang berbeda
//     const renderOidSelect = (isEditMode) => {
//         const currentType = isEditMode ? editingWidget?.type : selectedWidgetType;
//         const isSingleHostMulti = singleHostMultiOidTypes.includes(currentType);
//         const isMulti = allMultiSelectTypes.includes(currentType);
        
//         const oidValue = selectedOidIds[0] || '';
//         const oidOnChange = e => {
//             setSelectedOidIds(e.target.value ? [e.target.value] : []);
//             // Hanya reset host selection jika OID select BUKAN tipe single-host-multi-oid
//             if (!isSingleHostMulti) setSelectedHostIds([]); 
//         };
        
//         if (isSingleHostMulti) { // LED Status Table, LED Channel Table, LED Selector Table, dan LED Diffuser Table
//             return (
//                  <MultiSelect 
//                     label="Pilih OID (Multi - c1, c2, ...)" 
//                     selectedValues={selectedOidIds} 
//                     onChange={setSelectedOidIds} 
//                     options={availableOids} 
//                     required 
//                     size={4}
//                 />
//             );
//         } else if (isMulti) { // MultiChart, Table, StatusTable
//             return (
//                 <MultiSelect 
//                     label="Pilih OID (Multi - Shift/Ctrl + Klik)" 
//                     selectedValues={selectedOidIds} 
//                     onChange={setSelectedOidIds} 
//                     options={availableOids} 
//                     required 
//                     size={4}
//                 />
//             );
//         } else if (singleSelectTypes.includes(currentType)) {
//              return (
//                 <Select 
//                     label="Pilih OID (Single)" 
//                     value={oidValue}
//                     onChange={oidOnChange} 
//                     options={[
//                         { label: '--- Pilih OID ---', value: '', disabled: true },
//                         ...availableOids 
//                     ]} 
//                     required 
//                 />
//             );
//         }
//         return null;
//     }


//     // Logic Default Code
//     // Di DashboardEditor, update getDefaultLogicCode dengan yang lebih simple:

// const getDefaultLogicCode = (widgetType) => {
//     if (widgetType === 'LEDDiffuserTable') return defaultDiffuserLogicCode;
//     if (widgetType === 'LEDSelectorTable') return defaultSelectorLogicCode;
//     if (widgetType === 'LEDChannelTable') return defaultChannelLogicCode;
//     if (widgetType === 'LEDOutputGrid') {
//         return `// Baris A (Merah), Baris B (Kuning)
//             // Input: c1, c2, c3, c4, c5 (Nilai SNMP)
//             // Logika: 1 = LED A Aktif, 2 = LED B Aktif, 3 = Keduanya Aktif

//             const check = (val) => ({
//                 A: val == 1 || val == 3,
//                 B: val == 2 || val == 3
//             });

//             return {
//                 Ch1: check(c1),
//                 Ch2: check(c2),
//                 Ch3: check(c3),
//                 Ch4: check(c4),
//                 Ch5: check(c5)
//             };`;
//         }
//     // LOGIC CODE SUPER SIMPLE untuk PTT/SQ/ACT
//     return `// LOGIC CODE SUPER SIMPLE
// // c1, c2, c3 sudah diparse ke angka (0, 1, 2, dll)

// // Tampilkan nilai di console untuk debugging
// console.log("PTT Logic - c1:", c1, "c2:", c2, "c3:", c3);

// // Logika sangat simple:
// // 1 = LED A (Merah) aktif
// // 2 = LED B (Kuning) aktif  
// // 0 atau lainnya = Tidak aktif

// const ptt = c1 === 1 ? 'A' : (c1 === 2 ? 'B' : 'N/A');
// const sq = c2 === 1 ? 'A' : (c2 === 2 ? 'B' : 'N/A');
// const act = c3 === 1 ? 'A' : (c3 === 2 ? 'B' : 'N/A');

// // Atau logika alternatif jika ingin ACT mengikuti PTT & SQ
// // const act = (c1 === 1 || c2 === 1) ? 'A' : 'N/A';

// return {
//     PTT: ptt,
//     SQ: sq, 
//     ACT: act
// };`;
// };



//     return (
//         <Card className="flex flex-col h-full p-6">
//             <div className="flex justify-between items-center mb-6 border-b pb-4">
//                 <h2 className="text-2xl font-bold text-gray-800 flex items-center space-x-2">
//                     <LayoutDashboard className="w-7 h-7 text-indigo-600" />
//                     <span>{activeDashboard ? activeDashboard.name : 'Dashboard Monitoring'}</span>
//                 </h2>
//                 <Button icon={Plus} onClick={() => { 
//                     closeAllMenus(); 
//                     // Reset state modal tambah
//                     setSelectedHostIds([]);
//                     setSelectedOidIds([]);
//                     setCustomLogicCode(getDefaultLogicCode('LEDStatusTable')); // Default PTT/SQ/ACT
//                     setSelectedWidgetType('Indicator');
//                     setIsAddWidgetModalOpen(true); 
//                 }}>Tambah Widget</Button> 
//             </div>

//             {/* PERUBAHAN: Menggunakan flex wrap untuk layout dinamis Resizable */}
//             <div className="flex flex-wrap gap-6 flex-grow items-start content-start">
//                 {(activeDashboard?.widgets || []).map(widget => renderWidget(widget))}
//                 {(activeDashboard?.widgets?.length === 0 || !activeDashboard) && (
//                     <div className="w-full text-center py-20 text-gray-500 border-2 border-dashed border-gray-300 rounded-xl">
//                         <LayoutDashboard className="w-12 h-12 mx-auto mb-4" />
//                         <p className="font-semibold text-lg">Dashboard Kosong</p>
//                         <p>Silakan klik "Tambah Widget" untuk memulai konfigurasi monitoring.</p>
//                     </div>
//                 )}
//             </div>

//             {/* Modal Tambah Widget */}
//             <Modal isOpen={isAddWidgetModalOpen} onClose={() => setIsAddWidgetModalOpen(false)} title="Tambah Widget Baru">
//                 <form onSubmit={handleAddWidget} className="space-y-4">
//                     <Select label="Tipe Widget" 
//                         value={selectedWidgetType} 
//                         onChange={e => {
//                             const newType = e.target.value;
//                             setSelectedWidgetType(newType);
//                             // Reset OID/Host/Logic saat tipe berubah
//                             setSelectedHostIds([]);
//                             setSelectedOidIds([]);
//                             setCustomLogicCode(getDefaultLogicCode(newType));
//                         }} 
//                         options={widgetOptions} required />

//                     {/* Konfigurasi OID */}
//                     {renderOidSelect(false)}
                    
//                     {/* Konfigurasi Host */}
//                     {renderHostSelect(false)}
                    
//                     {/* Kode Logika Kustom (Hanya untuk tipe singleHostMultiOidTypes) */}
//                     {singleHostMultiOidTypes.includes(selectedWidgetType) && (
//                         <CodeInput 
//                             label={`Kode Logika Kustom (JavaScript). Target: ${selectedWidgetType === 'LEDDiffuserTable' ? '5 Channel + Bypass Status' : (selectedWidgetType === 'LEDSelectorTable' ? '4 Channel Status (Ch1...Ch4)' : (selectedWidgetType === 'LEDChannelTable' ? '5 Channel Status (Ch1...Ch5)' : 'PTT/SQ/ACT Status'))}`}
//                             value={customLogicCode}
//                             onChange={e => setCustomLogicCode(e.target.value)}
//                             required
//                         />
//                     )}


//                     <div className="flex justify-end pt-4">
//                         <Button 
//                             type="submit" 
//                             disabled={
//                                 (singleHostMultiOidTypes.includes(selectedWidgetType) && (selectedHostIds.length !== 1 || selectedOidIds.length === 0 || !customLogicCode)) ||
//                                 (multiSelectTypes.includes(selectedWidgetType) && (selectedHostIds.length === 0 ||              selectedOidIds.length === 0)) || 
//                                 (singleSelectTypes.includes(selectedWidgetType) && (selectedHostIds.length !== 1 || selectedOidIds.length !== 1)) ||
//                                 hosts.length === 0 || availableOids.length === 0}>
//                             Tambahkan ke Dashboard
//                         </Button>
//                     </div>
//                 </form>
//             </Modal>
            
//             {/* Modal Edit Widget - KODE DIPERLUKAN DI BAWAH */}
//             <Modal isOpen={isEditWidgetModalOpen} 
//                 onClose={() => {
//                     setIsEditWidgetModalOpen(false);
//                     setEditingWidget(null); // Reset editingWidget saat modal ditutup
//                     setCustomLogicCode('');
//                 }} 
//                 title={`Edit Widget (${editingWidget?.type})`}
//             >
//                 {editingWidget ? (
//                     <form onSubmit={handleSaveEditWidget} className="space-y-4">
//                         <p className="text-sm text-gray-500">Mengedit Widget ID: <span className="font-mono text-gray-700">{editingWidget.id}</span></p>
                        
//                         {/* Menampilkan tipe widget yang sedang diedit */}
//                         <div className="flex flex-col space-y-1">
//                             <label className="text-sm font-medium text-gray-700">Tipe Widget</label>
//                              <div className="p-3 border border-gray-300 rounded-lg bg-gray-100 text-gray-800 font-semibold">
//                                 {/* Menampilkan label yang ramah pengguna */}
//                                 {widgetOptions.find(opt => opt.value === editingWidget.type)?.label || editingWidget.type}
//                             </div>
//                         </div>
                        
//                         {/* Konfigurasi OID */}
//                         {renderOidSelect(true)}
                        
//                         {/* Konfigurasi Host */}
//                         {renderHostSelect(true)}
                        
//                         {/* Kode Logika Kustom (Hanya untuk tipe singleHostMultiOidTypes) */}
//                         {singleHostMultiOidTypes.includes(editingWidget.type) && (
//                             <CodeInput 
//                                 label={`Kode Logika Kustom (JavaScript). Target: ${editingWidget.type === 'LEDDiffuserTable' ? '5 Channel + Bypass Status' : (editingWidget.type === 'LEDSelectorTable' ? '4 Channel Status (Ch1...Ch4)' : (editingWidget.type === 'LEDChannelTable' ? '5 Channel Status (Ch1...Ch5)' : 'PTT/SQ/ACT Status'))}`}
//                                 value={customLogicCode}
//                                 onChange={e => setCustomLogicCode(e.target.value)}
//                                 required
//                             />
//                         )}

                        
//                         <div className="flex justify-end pt-4">
//                             <Button type="button" variant="secondary" onClick={() => {
//                                 setIsEditWidgetModalOpen(false);
//                                 setEditingWidget(null);
//                                 setCustomLogicCode('');
//                             }}>Batal</Button>
//                             <Button 
//                                 type="submit" 
//                                 variant="primary" 
//                                 className="ml-3" 
//                                 disabled={
//                                     (singleHostMultiOidTypes.includes(editingWidget.type) && (selectedHostIds.length !== 1 || selectedOidIds.length === 0 || !customLogicCode)) ||
//                                     (multiSelectTypes.includes(editingWidget.type) && (selectedHostIds.length === 0 || selectedOidIds.length === 0)) ||
//                                     (singleSelectTypes.includes(editingWidget.type) && (selectedHostIds.length !== 1 || selectedOidIds.length !== 1))
//                                 }>
//                                 Simpan Perubahan
//                             </Button>
//                         </div>
//                     </form>
//                 ) : (
//                     <p>Memuat data widget...</p>
//                 )}
//             </Modal>

//         </Card>
//     );
// };

// --- KOMPONEN UTAMA DASHBOARD (DENGAN DROPDOWN FILTER & DEFAULT DASHBOARD UTAMA) ---

// --- KOMPONEN UTAMA DASHBOARD (FIXED: PERBAIKAN TOTAL LAYAR BLANK & FILTER) ---
/// GANTI BAGIAN ATAS WIDGETCARD MENJADI VERSI MANDIRI API BERIKUT:
const WidgetCard = ({ 
    widget, hosts, oids, currentData, dataHistory, isMonitoring, locations,
    handleDeleteWidget, handleEditWidget, openMenuId, setOpenMenuId,
    singleSelectTypes, singleHostMultiOidTypes, multiSelectTypes, allMultiSelectTypes,
    updateDocument, activeDashboard // Tangkap properti baru di sini
}) => {
    
    // Inisialisasi ukuran dasar awal
    const initialSize = useMemo(() => ({ 
        width: widget.width || (widget.type === 'Map' || widget.type === 'LLM_Analysis' ? '700px' : '350px'),
        height: widget.height || '320px', 
    }), [widget.width, widget.height, widget.type]);

    // FUNGSI PERBAIKAN UTAMA: Pengeksekusi REST API MongoDB langsung saat resize selesai
    const handleWidgetResizePersist = useCallback((widgetId, newSize) => {
        if (!activeDashboard || !updateDocument) return;

        // Petakan ulang seluruh susunan widget dengan menyisipkan dimensi baru
        const updatedWidgets = activeDashboard.widgets.map(w => 
            w.id === widgetId ? { ...w, ...newSize } : w
        );

        // Kirim HTTP PUT ke backend REST API port 3001
        updateDocument('dashboards', activeDashboard.id, { widgets: updatedWidgets });
    }, [activeDashboard, updateDocument]);
    
    // PANGGIL HOOK RESIZABLE DENGAN ATRIBUSI FUNGSI BARU KITA
    const { size, widgetRef, ResizeHandle } = useResizable(initialSize, (newSize) => {
        handleWidgetResizePersist(widget.id, newSize);
    });

    // SINKRONISASI VISUAL: Memaksa elemen DOM mengikuti manifest database MongoDB terbaru
    useEffect(() => {
        if (widgetRef.current && widget.width && widget.height) {
            widgetRef.current.style.width = widget.width;
            widgetRef.current.style.height = widget.height;
        }
    }, [widget.width, widget.height]);

    const isSingleHostMulti = singleHostMultiOidTypes.includes(widget.type);
    const isMulti = allMultiSelectTypes.includes(widget.type);
    
    let widgetHosts = [];
    let widgetOids = [];

    if (isMulti) {
        const hostId = isSingleHostMulti ? widget.hostId : (widget.hostIds || []);
        if (isSingleHostMulti) {
             const host = hosts.find(h => h.id === hostId);
             if (host) widgetHosts.push(host);
        } else {
            widgetHosts = (widget.hostIds || []).map(id => hosts.find(h => h.id === id)).filter(Boolean);
        }
        widgetOids = (widget.oidIds || []).map(id => oids.find(o => o.id === id)).filter(Boolean);
    } else {
        const host = hosts.find(h => h.id === widget.hostId);
        const oid = oids.find(o => o.id === widget.oidId);
        if (host) widgetHosts.push(host);
        if (oid) widgetOids.push(oid);
    }

    const host = widgetHosts.length > 0 ? widgetHosts[0] : null;
    const oid = widgetOids.length > 0 ? widgetOids[0] : null;
    const isDataWidget = singleSelectTypes.includes(widget.type);

    if (isDataWidget && (!host || !oid)) {
        return (
            <div 
                ref={widgetRef}
                className="relative shadow-xl rounded-xl bg-white p-4 flex flex-col items-center justify-center text-center border border-gray-200"
                style={{ width: size.width, height: size.height, minWidth: '250px', minHeight: '280px' }}
            >
                <Cpu className="w-6 h-6 text-gray-300 mb-1 animate-pulse" />
                <span className="text-[11px] font-semibold text-gray-500">Widget Global (Bawaan Utama)</span>
                <span className="text-[10px] text-gray-400 mt-0.5">Pindahkan lokasi ke "Dashboard Utama" untuk memantau data</span>
                <WidgetMenu 
                    widget={widget} onDelete={handleDeleteWidget} onEdit={handleEditWidget}
                    isMenuOpen={openMenuId === widget.id} setIsMenuOpen={(isOpen) => setOpenMenuId(isOpen ? widget.id : null)}
                />
            </div>
        );
    }

    const commonProps = {
        host: isMulti && !isSingleHostMulti ? widgetHosts : host,
        oid: isMulti && !isSingleHostMulti ? widgetOids : oid,
        hostName: host?.name || 'Global',
        oidName: oid?.name || 'Global',
        unit: oid?.unit || '',
        oidData: currentData, 
        history: dataHistory,
        isMonitoring: isMonitoring 
    };

    const renderComponent = () => {
        switch (widget.type) {
            case 'Indicator': return <IndicatorWidget {...commonProps} />;
            case 'Chart': return <ChartWidget {...commonProps} />;
            case 'MultiChart': return <MultiChartWidget hosts={widgetHosts} oids={widgetOids} oidData={currentData} history={dataHistory} isMonitoring={isMonitoring} />;
            case 'StatusBarChart': return <StatusBarChartWidget hosts={widgetHosts} oids={widgetOids} oidData={currentData} history={dataHistory} isMonitoring={isMonitoring} />;
            case 'Table': return <TableWidget hosts={widgetHosts} oids={widgetOids} oidData={currentData} isMonitoring={isMonitoring} />;
            case 'StatusTable': return <StatusTableWidget hosts={widgetHosts} oids={widgetOids} oidData={currentData} isMonitoring={isMonitoring} />;
            case 'StatusTable2': return <StatusTableWidget2 hosts={widgetHosts} oids={widgetOids} oidData={currentData} isMonitoring={isMonitoring} />;
            case 'LEDStatusTable': return <LEDStatusTableWidget hosts={widgetHosts} oids={widgetOids} oidData={currentData} isMonitoring={isMonitoring} widget={widget} />;
            case 'LEDChannelTable': return <LEDChannelTableWidget hosts={widgetHosts} oids={widgetOids} oidData={currentData} isMonitoring={isMonitoring} widget={widget} />;
            case 'LEDSelectorTable': return <LEDSelectorTableWidget hosts={widgetHosts} oids={widgetOids} oidData={currentData} isMonitoring={isMonitoring} widget={widget} />;
            case 'LEDDiffuserTable': return <LEDDiffuserTableWidget hosts={widgetHosts} oids={widgetOids} oidData={currentData} isMonitoring={isMonitoring} widget={widget} />;
            case 'Map': return <MapWidget locations={locations} hosts={hosts} />;
            case 'LLM_Analysis': return <LLMAnalysisWidget currentData={currentData} hosts={hosts} oids={oids} />;
            case 'LEDOutputGrid': return <LEDOutputGridWidget hosts={widgetHosts} oids={widgetOids} oidData={currentData} isMonitoring={isMonitoring} widget={widget} />;
            default: return <div className="p-4 bg-yellow-100 text-yellow-700 rounded-xl text-xs">Widget Tipe Tidak Dikenal</div>;
        }
    };

    return (
        <div 
            ref={widgetRef}
            className="relative shadow-xl rounded-xl bg-white transition-shadow duration-300 hover:shadow-2xl"
            style={{ width: size.width, height: size.height, minWidth: '250px', minHeight: '280px' }}
        >
            <div className="w-full h-full">{renderComponent()}</div>
            {widget.type !== 'Map' && widget.type !== 'LLM_Analysis' && (
                <>
                    <ResizeHandle direction="s" /><ResizeHandle direction="e" /><ResizeHandle direction="se" />
                </>
            )}
            <WidgetMenu 
                widget={widget} onDelete={handleDeleteWidget} onEdit={handleEditWidget}
                isMenuOpen={openMenuId === widget.id} setIsMenuOpen={(isOpen) => setOpenMenuId(isOpen ? widget.id : null)}
            />
        </div>
    );
};


// --- KOMPONEN DASHBOARD UTAMA YANG DI-REFACTOR TOTAL ---
const DashboardEditor = ({ hosts, oids, locations, addDocument, activeDashboard, updateDocument, currentData, dataHistory, isMonitoring }) => {
    const [isAddWidgetModalOpen, setIsAddWidgetModalOpen] = useState(false); 
    const [isEditWidgetModalOpen, setIsEditWidgetModalOpen] = useState(false);
    const [selectedWidgetType, setSelectedWidgetType] = useState('Indicator');
    
    // FILTER UTAMA
    const [activeLocationFilter, setActiveLocationFilter] = useState('main_dashboard');
    const [activeSystemFilter, setActiveSystemFilter] = useState('PTT');

    const [selectedHostIds, setSelectedHostIds] = useState([]);
    const [selectedOidIds, setSelectedOidIds] = useState([]);
    const [customLogicCode, setCustomLogicCode] = useState('');

    const [editingWidget, setEditingWidget] = useState(null);
    const [openMenuId, setOpenMenuId] = useState(null); 
    
    const singleSelectTypes = useMemo(() => ['Indicator', 'Chart'], []);
    const singleHostMultiOidTypes = useMemo(() => ['LEDStatusTable', 'LEDChannelTable', 'LEDSelectorTable', 'LEDDiffuserTable'], []); 
    const multiSelectTypes = useMemo(() => ['Table', 'StatusTable', 'StatusTable2', 'MultiChart', 'StatusBarChart'], []); 
    const allMultiSelectTypes = useMemo(() => [...singleHostMultiOidTypes, ...multiSelectTypes], [singleHostMultiOidTypes, multiSelectTypes]);

    const closeAllMenus = useCallback(() => setOpenMenuId(null), []);

    const filteredWidgets = useMemo(() => {
        if (!activeDashboard?.widgets) return [];
        return activeDashboard.widgets.filter(widget => {
            if (activeLocationFilter === 'main_dashboard') {
                return !widget.locationId || widget.locationId === 'main_dashboard';
            } 
            return widget.locationId === activeLocationFilter && widget.systemType === activeSystemFilter;
        });
    }, [activeDashboard, activeLocationFilter, activeSystemFilter]);
    
    const handleEditWidget = useCallback((widget) => {
        setEditingWidget(widget);
        setSelectedWidgetType(widget.type);
        const isMulti = allMultiSelectTypes.includes(widget.type);
        if (isMulti) {
            setSelectedHostIds(widget.hostIds || (widget.hostId ? [widget.hostId] : []));
            setSelectedOidIds(widget.oidIds || []);
            setCustomLogicCode(widget.logicCode || '');
        } else {
            setSelectedHostIds(widget.hostId ? [widget.hostId] : []);
            setSelectedOidIds(widget.oidId ? [widget.oidId] : []);
            setCustomLogicCode('');
        }
        setIsEditWidgetModalOpen(true);
    }, [allMultiSelectTypes]);

    const handleSaveEditWidget = (e) => {
        e.preventDefault();
        if (!editingWidget || !activeDashboard) return;

        const widgetType = editingWidget.type;
        const isSingleHostMulti = singleHostMultiOidTypes.includes(widgetType);
        const isMulti = allMultiSelectTypes.includes(widgetType);

        const updatedWidget = {
            ...editingWidget,
            type: widgetType,
            hostId: isMulti && !isSingleHostMulti ? undefined : selectedHostIds[0],
            oidId: isMulti ? undefined : selectedOidIds[0],
            hostIds: isMulti && !isSingleHostMulti ? selectedHostIds : undefined,
            oidIds: isMulti ? selectedOidIds : undefined,
            logicCode: isSingleHostMulti ? customLogicCode : undefined,
        };

        const newWidgets = activeDashboard.widgets.map(w => w.id === updatedWidget.id ? updatedWidget : w);
        updateDocument('dashboards', activeDashboard.id, { widgets: newWidgets });
        setIsEditWidgetModalOpen(false);
        setEditingWidget(null);
    };
    
    const handleResizeWidget = useCallback((widgetId, newSize) => {
        if (!activeDashboard) return;
        const newWidgets = activeDashboard.widgets.map(w => w.id === widgetId ? { ...w, ...newSize } : w);
        updateDocument('dashboards', activeDashboard.id, { widgets: newWidgets });
    }, [activeDashboard, updateDocument]);

    const handleDeleteWidget = useCallback((widgetId) => {
        if (!activeDashboard) return;
        if (window.confirm(`Yakin ingin menghapus widget dari dashboard ini?`)) {
            const newWidgets = activeDashboard.widgets.filter(w => w.id !== widgetId);
            updateDocument('dashboards', activeDashboard.id, { widgets: newWidgets });
        }
    }, [activeDashboard, updateDocument]);

    const widgetOptions = [
        { label: 'Indikator Nyala/Mati (Single)', value: 'Indicator' },
        { label: 'Grafik/Chart (Single)', value: 'Chart' },
        { label: 'Grafik/Chart (Multi Nilai)', value: 'MultiChart' }, 
        { label: 'Grafik/Chart (Multi Status)', value: 'StatusBarChart' }, 
        { label: 'Tabel Data (Multi Nilai)', value: 'Table' },
        { label: 'Tabel Data (Multi Status)', value: 'StatusTable' }, 
        { label: 'Tabel Data (Multi Status - R)', value: 'StatusTable2' },
        { label: 'LED PTT/SQ/ACT (Logic Kustom)', value: 'LEDStatusTable' },
        { label: 'LED Channel 1-5 (V24 Logic)', value: 'LEDChannelTable' }, 
        { label: 'LED Selector 1-4 (RS232 Logic)', value: 'LEDSelectorTable' },
        { label: 'LED Diffuser 5CH + Bypass (Logic)', value: 'LEDDiffuserTable' },
        { label: 'Peta Lokasi Host', value: 'Map' },
        { label: 'Analisis AI (LLM)', value: 'LLM_Analysis' },
        { label: 'V.24 SELECTOR 5CH', value: 'LEDOutputGrid' },
    ];
    
    const availableOids = useMemo(() => {
        return oids.filter(oid => oid.monitoredHosts && oid.monitoredHosts.length > 0)
                   .map(oid => ({ label: oid.name, value: oid.id }));
    }, [oids]);

    const availableHosts = useMemo(() => {
        const targetOidIds = isEditWidgetModalOpen || isAddWidgetModalOpen ? selectedOidIds : [];
        const baselineHosts = activeLocationFilter === 'main_dashboard' 
            ? hosts 
            : hosts.filter(h => h.locationId === activeLocationFilter);

        if (targetOidIds.length === 0) {
            return baselineHosts.map(h => ({ label: h.name, value: h.id }));
        }
        
        const monitoredHostIds = new Set();
        oids.forEach(oid => {
            if (targetOidIds.includes(oid.id)) {
                (oid.monitoredHosts || []).forEach(hostId => monitoredHostIds.add(hostId));
            }
        });
        
        const filtered = baselineHosts.filter(h => monitoredHostIds.has(h.id));
        return filtered.length > 0 
            ? filtered.map(h => ({ label: h.name, value: h.id }))
            : baselineHosts.map(h => ({ label: h.name, value: h.id }));
    }, [selectedOidIds, hosts, oids, isEditWidgetModalOpen, isAddWidgetModalOpen, activeLocationFilter]);

    const getDefaultLogicCode = (widgetType) => {
        if (widgetType === 'LEDDiffuserTable') return `return { Ch1: c1==1, Ch2: c2==1, Ch3: c3==1, Ch4: c4==1, Ch5: c5==1, Bypass: c6==1 };`;
        if (widgetType === 'LEDSelectorTable') return `return { Ch1: {A: c1==1, B: c1==2}, Ch2: {A: c2==1, B: c2==2}, Ch3: {A: c3==1, B: c3==2}, Ch4: {A: c4==1, B: c4==2} };`;
        if (widgetType === 'LEDChannelTable') return `return { Ch1: {A: c1==1, B: c1==2}, Ch2: {A: c2==1, B: c2==2}, Ch3: {A: c3==1, B: c3==2}, Ch4: {A: c4==1, B: c4==2}, Ch5: {A: c5==1, B: c5==2} };`;
        if (widgetType === 'LEDOutputGrid') return `return { Ch1: {A: c1==1, B: c1==3}, Ch2: {A: c2==1, B: c2==3}, Ch3: {A: c3==1, B: c3==3}, Ch4: {A: c4==1, B: c4==3}, Ch5: {A: c5==1, B: c5==3} };`;
        return `return { PTT: c1===1?'A':'N/A', SQ: c2===1?'A':'N/A', ACT: c3===1?'A':'N/A' };`;
    };

    const handleAddWidget = (e) => {
        e.preventDefault();
        const isSingleHostMulti = singleHostMultiOidTypes.includes(selectedWidgetType);
        const isMulti = allMultiSelectTypes.includes(selectedWidgetType);
        
        let defaultWidth = '350px';
        let defaultHeight = '320px';
        if (selectedWidgetType === 'Map' || selectedWidgetType === 'LLM_Analysis') {
            defaultWidth = '700px'; 
        }

        const newWidget = {
            id: generateId(),
            type: selectedWidgetType,
            width: defaultWidth,
            height: defaultHeight,
            locationId: activeLocationFilter,
            systemType: activeLocationFilter === 'main_dashboard' ? undefined : activeSystemFilter,
            hostId: isMulti && !isSingleHostMulti ? undefined : selectedHostIds[0],
            oidId: isMulti ? undefined : selectedOidIds[0],
            hostIds: isMulti && !isSingleHostMulti ? selectedHostIds : undefined,
            oidIds: isMulti ? selectedOidIds : undefined,
            logicCode: isSingleHostMulti ? customLogicCode : undefined,
        };

        if (activeDashboard) {
            const newWidgets = [...(activeDashboard.widgets || []), newWidget];
            updateDocument('dashboards', activeDashboard.id, { widgets: newWidgets });
        } else {
            addDocument('dashboards', { name: 'Dashboard Monitoring', widgets: [newWidget], isPublic: false });
        }

        setSelectedHostIds([]);
        setSelectedOidIds([]);
        setCustomLogicCode('');
        setSelectedWidgetType('Indicator');
        setIsAddWidgetModalOpen(false); 
    };
    
    const renderHostSelect = (isEditMode) => {
        const currentType = isEditMode ? editingWidget?.type : selectedWidgetType;
        const isSingleHost = singleHostMultiOidTypes.includes(currentType);
        const hostValue = selectedHostIds[0] || '';
        const hostOnChange = e => setSelectedHostIds(e.target.value ? [e.target.value] : []);
        const hostDisabled = selectedOidIds.length === 0 || availableHosts.length === 0;

        if (isSingleHost) {
            const listHosts = activeLocationFilter === 'main_dashboard' ? hosts : hosts.filter(h => h.locationId === activeLocationFilter);
            return (
                <Select label="Pilih Host (Single)" value={hostValue} onChange={hostOnChange} 
                    options={[{ label: '--- Pilih Host ---', value: '', disabled: true }, ...listHosts.map(h => ({ label: h.name, value: h.id }))]} 
                    required disabled={availableHosts.length === 0} />
            );
        } else if (singleSelectTypes.includes(currentType)) {
            return (
                 <Select label="Pilih Host (Single)" value={hostValue} onChange={hostOnChange} 
                    options={[{ label: '--- Pilih Host ---', value: '', disabled: true }, ...availableHosts]} required disabled={hostDisabled} />
            );
        } else if (multiSelectTypes.includes(currentType)) {
            return (
                 <MultiSelect label="Pilih Host (Multi)" selectedValues={selectedHostIds} onChange={setSelectedHostIds} options={availableHosts} required size={4} disabled={hostDisabled} />
            );
        }
        return null;
    };

    const renderOidSelect = (isEditMode) => {
        const currentType = isEditMode ? editingWidget?.type : selectedWidgetType;
        const isSingleHostMulti = singleHostMultiOidTypes.includes(currentType);
        const isMulti = allMultiSelectTypes.includes(currentType);
        const oidValue = selectedOidIds[0] || '';
        
        if (isMulti) {
            return (
                 <MultiSelect label="Pilih OID (Multi)" selectedValues={selectedOidIds} 
                    onChange={(vals) => { setSelectedOidIds(vals); if(!isSingleHostMulti) setSelectedHostIds([]); }} options={availableOids} required size={4} />
            );
        } else if (singleSelectTypes.includes(currentType)) {
             return (
                <Select label="Pilih OID (Single)" value={oidValue} 
                    onChange={e => { setSelectedOidIds(e.target.value ? [e.target.value] : []); setSelectedHostIds([]); }} options={[{ label: '--- Pilih OID ---', value: '', disabled: true }, ...availableOids]} required />
            );
        }
        return null;
    }

    return (
        <div className="space-y-6">
            <div className="bg-white p-5 shadow-sm rounded-xl border border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center space-x-3">
                    <LayoutDashboard className="w-7 h-7 text-indigo-600" />
                    <div>
                        <h2 className="text-xl font-bold text-gray-800">
                            {activeLocationFilter === 'main_dashboard' ? 'Dashboard Utama' : (activeDashboard ? activeDashboard.name : 'Dashboard Monitoring')}
                        </h2>
                        <p className="text-xs text-gray-500 mt-0.5">
                            {activeLocationFilter === 'main_dashboard' ? 'Menampilkan semua data widget global bawaan aplikasi' : `Kategori Modul alat ${activeSystemFilter}`}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center space-x-2">
                        <span className="text-sm font-semibold text-gray-600">Lokasi:</span>
                        <select value={activeLocationFilter} onChange={(e) => setActiveLocationFilter(e.target.value)}
                            className="border border-gray-300 rounded-lg px-3 py-2 text-sm font-bold bg-gray-50 text-gray-800 focus:ring-2 focus:ring-indigo-500 focus:outline-none min-w-[170px]"
                        >
                            <option value="main_dashboard">⭐ Dashboard Utama</option>
                            {locations.map(loc => <option key={loc.id} value={loc.id}>{loc.name}</option>)}
                        </select>
                    </div>

                    {activeLocationFilter !== 'main_dashboard' && (
                        <div className="flex items-center space-x-2">
                            <span className="text-sm font-semibold text-gray-600">Sistem:</span>
                            <select value={activeSystemFilter} onChange={(e) => setActiveSystemFilter(e.target.value)}
                                className="border border-gray-300 rounded-lg px-3 py-2 text-sm font-bold bg-indigo-50 text-indigo-700 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                            >
                                <option value="PTT">PTT (Radio)</option>
                                <option value="VHF">VHF System</option>
                                <option value="AFTN">AFTN System</option>
                                {/* TAMBAHKAN BARIS INI: */}
                                <option value="V24_DIFFUSER">V24 Diffuser</option>
                                <option value="DIVIDER">Divider System</option>
                            </select>
                        </div>
                    )}

                    <Button icon={Plus} onClick={() => { 
                        closeAllMenus(); setSelectedHostIds([]); setSelectedOidIds([]);
                        setCustomLogicCode(getDefaultLogicCode('Indicator')); setSelectedWidgetType('Indicator');
                        setIsAddWidgetModalOpen(true); 
                    }}>Tambah Widget</Button> 
                </div>
            </div>

            {/* GRID RENDER YANG AMAN: Menggunakan komponen WidgetCard mandiri */}
            {/* PERBARUI BLOK GRID RENDER DI DASHBOARDEDITOR MENJADI SEPERTI INI */}
            <div className="flex flex-wrap gap-6 items-start content-start min-h-[50vh]">
                {filteredWidgets.map(widget => (
                    <WidgetCard 
                        key={widget.id}
                        widget={widget}
                        hosts={hosts}
                        oids={oids}
                        currentData={currentData}
                        dataHistory={dataHistory}
                        isMonitoring={isMonitoring}
                        locations={locations}
                        handleResizeWidget={handleResizeWidget}
                        handleDeleteWidget={handleDeleteWidget}
                        handleEditWidget={handleEditWidget}
                        openMenuId={openMenuId}
                        setOpenMenuId={setOpenMenuId}
                        singleSelectTypes={singleSelectTypes}
                        singleHostMultiOidTypes={singleHostMultiOidTypes}
                        multiSelectTypes={multiSelectTypes}
                        allMultiSelectTypes={allMultiSelectTypes}
                        // TAMBAHKAN DUA BARIS PENTING INI:
                        updateDocument={updateDocument}
                        activeDashboard={activeDashboard}
                    />
                ))}
                {filteredWidgets.length === 0 && (
                    <div className="w-full text-center py-20 text-gray-400 bg-white border-2 border-dashed border-gray-200 rounded-xl shadow-inner">
                        <LayoutDashboard className="w-12 h-12 mx-auto mb-3 opacity-60 text-gray-400" />
                        <p className="font-semibold text-base text-gray-600">Kategori Ini Masih Kosong</p>
                        <p className="text-xs text-gray-400 mt-1 max-w-sm mx-auto">
                            {activeLocationFilter === 'main_dashboard' 
                                ? 'Belum ada widget di Dashboard Utama. Silakan klik Tambah Widget.'
                                : `Silakan buat widget baru khusus untuk sub-menu ${activeSystemFilter} di lokasi ini.`}
                        </p>
                    </div>
                )}
            </div>

            <Modal isOpen={isAddWidgetModalOpen} onClose={() => setIsAddWidgetModalOpen(false)} title="Tambah Widget Baru">
                <form onSubmit={handleAddWidget} className="space-y-4">
                    <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-lg p-3">
                        Widget disimpan ke: <strong>{activeLocationFilter === 'main_dashboard' ? 'Dashboard Utama (Global)' : `${activeSystemFilter} Dashboard`}</strong>.
                    </div>
                    <Select label="Tipe Widget" value={selectedWidgetType} 
                        onChange={e => {
                            const newType = e.target.value;
                            setSelectedWidgetType(newType); setSelectedHostIds([]); setSelectedOidIds([]);
                            setCustomLogicCode(getDefaultLogicCode(newType));
                        }} options={widgetOptions} required />

                    {renderOidSelect(false)}
                    {renderHostSelect(false)}
                    
                    {singleHostMultiOidTypes.includes(selectedWidgetType) && (
                    <CodeInput 
                        label={`Kode Logika Kustom (JavaScript). Target: ${
                            activeSystemFilter === 'DIVIDER'
                                ? 'Divider Status System'
                                : activeSystemFilter === 'V24_DIFFUSER' 
                                ? '5 Channel + Bypass Status (Diffuser)' 
                                : activeSystemFilter === 'AFTN' 
                                ? '4 Channel Status (AFTN Selector)' 
                                : activeSystemFilter === 'VHF' 
                                ? '5 Channel Status (V24 VHF Selector)' 
                                : 'PTT/SQ/ACT Status (Radio)'
                        }`} 
                        value={customLogicCode} 
                        onChange={e => setCustomLogicCode(e.target.value)} 
                        required 
                    />
                )}

                    <div className="flex justify-end pt-4">
                        <Button type="submit" disabled={hosts.length === 0 || availableOids.length === 0}>Tambahkan ke Dashboard</Button>
                    </div>
                </form>
            </Modal>
            
            <Modal isOpen={isEditWidgetModalOpen} onClose={() => { setIsEditWidgetModalOpen(false); setEditingWidget(null); }} title="Edit Widget">
                {editingWidget ? (
                    <form onSubmit={handleSaveEditWidget} className="space-y-4">
                        <Select label="Tipe Widget" value={selectedWidgetType} onChange={e => { setSelectedWidgetType(e.target.value); setCustomLogicCode(getDefaultLogicCode(e.target.value)); }} options={widgetOptions} required />
                        {renderOidSelect(true)}
                        {renderHostSelect(true)}
                        {/* GANTI bagian CodeInput di Modal Edit dengan baris aman ini: */}
                        {singleHostMultiOidTypes.includes(editingWidget.type) && (
                            <CodeInput 
                                label={`Kode Logika Kustom (JavaScript). Target: ${
                                    activeSystemFilter === 'DIVIDER'
                                        ? 'Divider Status System'
                                        : activeSystemFilter === 'V24_DIFFUSER' 
                                        ? '5 Channel + Bypass Status (Diffuser)' 
                                        : activeSystemFilter === 'AFTN' 
                                        ? '4 Channel Status (AFTN Selector)' 
                                        : activeSystemFilter === 'VHF' 
                                        ? '5 Channel Status (V24 VHF Selector)' 
                                        : 'PTT/SQ/ACT Status (Radio)'
                                }`} 
                                value={customLogicCode} 
                                onChange={e => setCustomLogicCode(e.target.value)} 
                                required 
                            />
                        )}
                        <div className="flex justify-end pt-4 space-x-2">
                            <Button type="button" variant="secondary" onClick={() => setIsEditWidgetModalOpen(false)}>Batal</Button>
                            <Button type="submit" variant="primary">Simpan Perubahan</Button>
                        </div>
                    </form>
                ) : <p>Memuat data widget...</p>}
            </Modal>
        </div>
    );
};

// --- KOMPONEN NAVIGASI & LAYOUT ---

const Sidebar = ({ activeMenu, setActiveMenu, hosts, oids, locations }) => {
    const NavItem = ({ icon: Icon, label, menuKey }) => {
        // PERBAIKAN: Memastikan preventDefault dipanggil sebelum setActiveMenu
        const handleClick = (e) => {
            e.preventDefault(); // Mencegah navigasi default anchor
            setActiveMenu(menuKey);
            console.log(`DEBUG: Menu set ke: ${menuKey}`);
        };

        return (
            <li className="mb-1">
                <a
                    href="#"
                    onClick={handleClick}
                    className={`flex items-center space-x-3 p-3 rounded-xl transition-colors duration-200 ${activeMenu === menuKey ? 'bg-indigo-600 text-white shadow-lg' : 'text-gray-600 hover:bg-indigo-100 hover:text-indigo-800'} w-full cursor-pointer`}
                >
                    <Icon className="w-5 h-5" />
                    <span className="font-medium">{label}</span>
                    {(menuKey === 'hostMaster' && hosts.length > 0) && <span className="text-xs ml-auto px-2 py-0.5 rounded-full bg-indigo-200 text-indigo-800">{hosts.length}</span>}
                    {(menuKey === 'oidMaster' && oids.length > 0) && <span className="text-xs ml-auto px-2 py-0.5 rounded-full bg-indigo-200 text-indigo-800">{oids.length}</span>}
                    {(menuKey === 'locationMaster' && locations.length > 0) && <span className="text-xs ml-auto px-2 py-0.5 rounded-full bg-indigo-200 text-indigo-800">{locations.length}</span>}
                </a>
            </li>
        );
    };

    return (
        <div className="fixed top-0 left-0 w-64 h-full bg-white p-6 flex flex-col shadow-2xl z-20">
            <div className="flex items-center mb-10 space-x-2">
                <Cpu className="w-8 h-8 text-indigo-600" />
                <h1 className="text-2xl font-extrabold text-gray-900">SNMP Monitor</h1>
            </div>

            <nav className="flex-grow">
                <ul className="space-y-1">
                    <NavItem icon={LayoutDashboard} label="Dashboard" menuKey="dashboard" />
                </ul>

                <p className="text-xs font-semibold uppercase text-gray-400 mt-6 mb-2 border-t pt-2">Master Data</p>
                <ul className="space-y-1">
                    {/* Perbaikan: Ganti hostList/oidList/locationList ke menu Master */}
                    <NavItem icon={Server} label="Host" menuKey="hostMaster" hosts={hosts} /> 
                    <NavItem icon={Cpu} label="OID" menuKey="oidMaster" oids={oids} /> 
                    <NavItem icon={Locate} label="Lokasi" menuKey="locationMaster" locations={locations} /> 
                    <NavItem icon={User} label="User (Simulasi)" menuKey="userMaster" />
                </ul>

                <p className="text-xs font-semibold uppercase text-gray-400 mt-6 mb-2 border-t pt-2">Detail & Laporan</p>
                <ul className="space-y-1">
                    <NavItem icon={Eye} label="List Host" menuKey="hostList" />
                    <NavItem icon={Eye} label="List OID" menuKey="oidList" />
                    <NavItem icon={Eye} label="List Lokasi" menuKey="locationList" />
                </ul>
            </nav>
        </div>
    );
};

// Menu List Detail (Menggunakan komponen MasterData sebagai template tampilan list) (Tidak perlu diubah)
const DetailList = (props) => {
    // Re-use MasterData component but without the "Tambah" button functionality.
    const columns = useMemo(() => {
        if (props.collectionName === 'locations') return ['Nama', 'Alamat', 'Koordinat'];
        if (props.collectionName === 'oids') return ['Nama', 'OID', 'Tipe', 'Satuan', 'Host Dipantau'];
        if (props.collectionName === 'hosts') return ['Nama', 'IP', 'Community', 'Lokasi'];
        return ['Data'];
    }, [props.collectionName]);

    const renderCellValue = (item, col) => {
        if (col === 'Nama') return item.name;
        if (col === 'Alamat') return item.address;
        if (col === 'Koordinat') return `Lat: ${item.latitude}, Lon: ${item.longitude}`;
        if (col === 'OID') return item.oid;
        if (col === 'Tipe') return item.type;
        if (col === 'Satuan') return item.unit;
        if (col === 'IP') return item.ip;
        if (col === 'Community') return item.community;
        if (col === 'Lokasi') {
            const location = props.dependencies.locations?.find(loc => loc.id === item.locationId);
            return location ? location.name : 'N/A';
        }
        if (col === 'Host Dipantau') {
            return (
                <ul className="list-disc list-inside space-y-0.5">
                    {item.monitoredHosts?.slice(0, 3).map(hostId => {
                        const host = props.dependencies.hosts?.find(h => h.id === hostId);
                        return <li key={hostId} className="text-gray-600 truncate">{host?.name || hostId}</li>;
                    })}
                    {item.monitoredHosts?.length > 3 && <li>... dan {item.monitoredHosts.length - 3} lainnya</li>}
                </ul>
            );
        }
        return '';
    };

    return (
        <Card className="flex flex-col h-full p-6">
            <h2 className="text-2xl font-bold text-gray-800 mb-4">{props.title}</h2>
            <div className="overflow-x-auto flex-grow">
                <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50 sticky top-0">
                        <tr>
                            {columns.map(col => (
                                <th key={col} className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{col}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                        {props.data.map(item => (
                            <tr key={item.id} className="hover:bg-indigo-50/50 transition-colors">
                                {columns.map(col => (
                                    <td key={col} className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                                        {renderCellValue(item, col)}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {props.data.length === 0 && (
                <div className="text-center py-10 text-gray-500">
                    Belum ada {props.title.toLowerCase()} yang ditambahkan di Master Data.
                </div>
            )}
        </Card>
    );
};


// --- APLIKASI UTAMA ---
const App = () => {
    const {
        isDataReady, 
        hosts, oids, locations, dashboards,
        addDocument, updateDocument, deleteDocument
    } = useMongoApi();

    const [activeMenu, setActiveMenu] = useState('dashboard');
    const [currentData, setCurrentData] = useState({}); 
    const [dataHistory, setDataHistory] = useState({}); 
    const [isMonitoring, setIsMonitoring] = useState(false);
    
    // --- UBAH DI SINI ---
    // Gunakan interval yang lebih lama (misal 10 detik atau 30 detik)
    // Nilai dalam milidetik (10000 = 10 detik)
    const monitoringInterval = 20000; 

    const activeDashboard = dashboards[0]; 

    // 1. Fungsi Monitoring SNMP (Berjalan di background) - PERBAIKAN SEKUENSAL
    const runMonitoring = useCallback(async () => {
        // Guard clause untuk membatasi monitoring jika data belum siap/kosong
        if (!isDataReady || hosts.length === 0 || oids.length === 0) return;

        setIsMonitoring(true);
        const updateQueue = [];

        // PERBAIKAN STABILITAS: Gunakan loop sekuensal (for-of) alih-alih Promise.all
        // untuk mencegah "banjir" permintaan yang melumpuhkan CPU Arduino Mega.
        for (const oid of oids) {
            const oidId = oid.id;

            if (!oid.monitoredHosts || oid.monitoredHosts.length === 0) continue;
            
            for (const hostId of oid.monitoredHosts) {
                const host = hosts.find(h => h.id === hostId);
                if (!host) continue;

                try {
                    // SEKUENSAL: Tunggu hasil dari satu host sebelum lanjut ke host berikutnya
                    const value = await fetchSNMPDataFromBackend(host, oid);
                    updateQueue.push({ hostId, oidId, value });
                    
                    // JEDA KECIL: Memberikan waktu CPU Arduino memproses Serial antar paket SNMP
                    await new Promise(resolve => setTimeout(resolve, 10)); 
                } catch (e) {
                    console.error(`Error monitoring ${host.name} - ${oid.name}:`, e);
                    updateQueue.push({ hostId, oidId, value: 'Error Monitoring' });
                }
            }
        }

        // Update state setelah semua data dalam antrian selesai diambil
        setCurrentData(prevData => {
            let newCurrentData = { ...prevData };
            updateQueue.forEach(({ hostId, oidId, value }) => {
                if (!newCurrentData[hostId]) newCurrentData[hostId] = {};
                newCurrentData[hostId][oidId] = value;
            });
            return newCurrentData;
        });

        setDataHistory(prevHistory => {
            let updatedHistory = JSON.parse(JSON.stringify(prevHistory));
            updateQueue.forEach(({ hostId, oidId, value }) => {
                let numericValue;
                if (typeof value === 'string') {
                    const parsed = parseFloat(value);
                    if (!isNaN(parsed)) {
                        numericValue = parsed;
                    } else {
                        const match = value.match(/\d+/);
                        numericValue = match ? parseInt(match[0], 10) : 0;
                    }
                } else if (typeof value === 'number') {
                    numericValue = value;
                } else {
                    numericValue = 0;
                }
                
                if (!updatedHistory[hostId]) updatedHistory[hostId] = {};
                if (!Array.isArray(updatedHistory[hostId][oidId])) updatedHistory[hostId][oidId] = [];

                if (!isNaN(numericValue)) {
                    updatedHistory[hostId][oidId].push(numericValue);
                    if (updatedHistory[hostId][oidId].length > 10) {
                        updatedHistory[hostId][oidId].shift();
                    }
                }
            });
            return updatedHistory;
        });

        setIsMonitoring(false);
    }, [isDataReady, hosts, oids]);


    // 2. Setup Interval Monitoring: Hanya aktif di menu Dashboard
    useEffect(() => {
        let intervalId;
        // Hanya jalankan interval jika data master sudah siap, ada OID, DAN menu aktif adalah dashboard
        if (isDataReady && oids.length > 0 && activeMenu === 'dashboard') {
            console.log("DEBUG: Memulai Interval Monitoring Live Data.");
            // Panggil runMonitoring() segera untuk mendapatkan data pertama
            runMonitoring(); 
            // Kemudian, set interval untuk pemanggilan berikutnya
            intervalId = setInterval(runMonitoring, monitoringInterval);
        } else {
             if (intervalId) clearInterval(intervalId);
             setIsMonitoring(false); // Pastikan status monitoring di-reset
        }
        
        return () => {
            // Membersihkan interval saat dependencies berubah atau komponen di-unmount/menu berpindah.
            if (intervalId) clearInterval(intervalId);
        };
    }, [isDataReady, oids.length, activeMenu, runMonitoring, monitoringInterval]);


    // 3. Render Konten
    const renderContent = () => {
        const dependencies = { hosts, oids, locations };
        const commonProps = { addDocument, updateDocument, deleteDocument };

        switch (activeMenu) {
            case 'dashboard':
                return (
                    <DashboardEditor
                        hosts={hosts}
                        oids={oids}
                        locations={locations}
                        activeDashboard={dashboards[0]} // Pastikan selalu menggunakan dashboards[0] jika ada
                        currentData={currentData}
                        dataHistory={dataHistory}
                        isMonitoring={isMonitoring} // Melewatkan status monitoring
                        {...commonProps}
                    />
                );
            case 'hostMaster':
                return <MasterData data={hosts} title="Master Data Host" collectionName="hosts" FormComponent={(props) => <HostForm {...props} locations={locations} />} dependencies={dependencies} {...commonProps} />;
            case 'oidMaster':
                return <MasterData data={oids} title="Master Data OID" collectionName="oids" FormComponent={(props) => <OidForm {...props} hosts={hosts} />} dependencies={dependencies} {...commonProps} />;
            case 'locationMaster':
                return <MasterData data={locations} title="Master Data Lokasi" collectionName="locations" FormComponent={LocationForm} dependencies={dependencies} {...commonProps} />;
            case 'userMaster':
                return <Card className="p-6"><h2 className="text-2xl font-bold mb-4">Master Data User (Simulasi)</h2><p className="text-gray-600">Fitur User Management akan diimplementasikan dalam pengembangan selanjutnya. Aplikasi ini menggunakan API RESTful (Node.js/Express) untuk koneksi MongoDB.</p></Card>;
            case 'hostList':
                return <DetailList data={hosts} title="Detail List Host" collectionName="hosts" dependencies={dependencies} />;
            case 'oidList':
                return <DetailList data={oids} title="Detail List OID" collectionName="oids" dependencies={dependencies} />;
            case 'locationList':
                return <DetailList data={locations} title="Detail List Lokasi" collectionName="locations" dependencies={dependencies} />;
            default:
                return <Card className="p-6"><h2 className="text-2xl font-bold">404 - Halaman Tidak Ditemukan</h2></Card>;
        }
    };

    if (!isDataReady) {
        return (
            <div className="flex items-center justify-center h-screen bg-gray-50">
                <div className="text-center p-6 bg-white rounded-xl shadow-lg">
                    <Settings className="w-8 h-8 mx-auto mb-3 text-indigo-500 animate-spin" />
                    <p className="text-lg font-medium text-gray-700">Mencoba Terhubung ke API MongoDB di http://localhost:3001...</p>
                    <p className="text-sm text-gray-500">Pastikan server API (Node.js/Express) Anda berjalan.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="flex min-h-screen bg-gray-100 font-sans">
            <Sidebar activeMenu={activeMenu} setActiveMenu={setActiveMenu} hosts={hosts} oids={oids} locations={locations} />

            <main className="ml-64 flex-grow p-8 overflow-y-auto">
                {/* Status Bar Monitoring */}
                <div className={`fixed top-4 right-4 z-50 px-4 py-2 rounded-full text-sm font-semibold transition-all duration-300 shadow-lg ${isMonitoring ? 'bg-yellow-500 text-white' : 'bg-green-500 text-white'}`}>
                    <div className="flex items-center space-x-2">
                        {isMonitoring ? <Loader2 className="w-4 h-4 animate-spin" /> : <Home className="w-4 h-4" />}
                        <span>{isMonitoring ? 'Monitoring Aktif...' : 'Status: Normal'}</span>
                    </div>
                </div>
                <div className="min-h-[90vh]">
                    {renderContent()}
                </div>
            </main>
        </div>
    );
};

const Loader = ({ className }) => (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
    </svg>
);


export default App;