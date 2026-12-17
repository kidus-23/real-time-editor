'use client'

import { useUser } from '@clerk/nextjs';
import { useRoom } from '@liveblocks/react/suspense';
import { doc } from 'firebase/firestore';
import { useDocumentData } from 'react-firebase-hooks/firestore';
import { db } from '@/firebase';

export default function useOwner() {
    const { user } = useUser();
    const { id } = useRoom();
    const email = user?.primaryEmailAddress?.emailAddress;
    const [membership] = useDocumentData(email ? doc(db, 'users', email, 'rooms', id) : null);
    return membership?.role === 'owner';
}
