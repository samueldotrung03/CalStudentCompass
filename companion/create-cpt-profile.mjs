#!/usr/bin/env node
// Script to create a CPT profile with June 1, 2027 start date
import fetch from 'node-fetch';

const BASE_URL = 'http://127.0.0.1:3000';

async function createCPTProfile() {
  console.log('Creating CPT profile for Summer 2027...');
  
  // Create profile
  const profileResponse = await fetch(`${BASE_URL}/api/profiles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'CPT Summer 2027',
      visaType: 'F-1',
      campus: 'UC Berkeley',
      sponsor: '',
      programEndDate: '2027-08-15',
      eadEndDate: '',
      dsoRecommendationDate: '',
    }),
  });
  
  const profile = await profileResponse.json();
  console.log('Profile created:', profile.id);
  
  // Create CPT-related deadlines
  const deadlines = [
    {
      title: 'CPT Authorization Start Date',
      dueDate: '2027-06-01',
      kind: 'personal',
      status: 'pending',
      note: 'CPT authorization must be obtained before starting work. Confirm with DSO.',
    },
    {
      title: 'Submit CPT Application to DSO',
      dueDate: '2027-04-15',
      kind: 'personal',
      status: 'pending',
      note: 'Submit CPT application at least 6-8 weeks before start date. Include offer letter.',
    },
    {
      title: 'Obtain CPT-Endorsed I-20',
      dueDate: '2027-05-15',
      kind: 'personal',
      status: 'pending',
      note: 'Receive updated I-20 with CPT authorization from DSO before starting work.',
    },
    {
      title: 'Review CPT Employer Offer Letter',
      dueDate: '2027-03-30',
      kind: 'personal',
      status: 'pending',
      note: 'Ensure offer letter matches CPT requirements: specific dates, job title, and location.',
    },
    {
      title: 'Enroll in CPT-Eligible Course',
      dueDate: '2027-05-01',
      kind: 'personal',
      status: 'pending',
      note: 'CPT must be integral to your degree program. Confirm course registration with advisor.',
    },
  ];
  
  for (const deadline of deadlines) {
    const response = await fetch(`${BASE_URL}/api/deadlines`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...deadline,
        profileId: profile.id,
      }),
    });
    const result = await response.json();
    console.log('Deadline created:', result.id, '-', deadline.title);
  }
  
  // Create related documents
  const documents = [
    {
      type: 'i20',
      status: 'needs_review',
      expiresOn: '2027-08-15',
      reviewOn: '2027-05-01',
      note: 'Ensure I-20 has CPT endorsement on page 2 before starting work.',
    },
    {
      type: 'passport',
      status: 'on_file',
      expiresOn: '2029-12-31',
      reviewOn: '2027-06-01',
      note: 'Passport must be valid for at least 6 months into the future.',
    },
  ];
  
  for (const doc of documents) {
    const response = await fetch(`${BASE_URL}/api/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...doc,
        profileId: profile.id,
      }),
    });
    const result = await response.json();
    console.log('Document created:', result.id, '-', doc.type);
  }
  
  console.log('\nCPT profile setup complete!');
  console.log('Profile ID:', profile.id);
  console.log('Key dates:');
  console.log('  - CPT Start: June 1, 2027');
  console.log('  - Application deadline: April 15, 2027');
  console.log('  - CPT I-20 deadline: May 15, 2027');
}

createCPTProfile().catch(console.error);
