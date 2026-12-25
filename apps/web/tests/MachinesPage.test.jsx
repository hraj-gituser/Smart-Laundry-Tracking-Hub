import React from 'react';
import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MachinesPage } from '../src/pages/resident/MachinesPage';
import { describe, it, expect } from 'vitest';

const queryClient = new QueryClient();

describe('MachinesPage Component', () => {
  it('renders machines header and search filter', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <MachinesPage />
        </BrowserRouter>
      </QueryClientProvider>
    );

    expect(screen.getByText(/laundry machines/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/search by name or id/i)).toBeInTheDocument();
  });
});
