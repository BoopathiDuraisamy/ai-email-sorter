import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import CategoryModal from '../components/CategoryModal';

describe('CategoryModal', () => {
  it('renders with empty fields for new category', () => {
    const onClose = vi.fn();
    const onSubmit = vi.fn();

    render(<CategoryModal onClose={onClose} onSubmit={onSubmit} />);

    expect(screen.getByText('Add New Category')).toBeInTheDocument();
    expect(screen.getByLabelText('Category Name')).toHaveValue('');
    expect(screen.getByLabelText('Description')).toHaveValue('');
  });

  it('renders with initial data for editing', () => {
    const onClose = vi.fn();
    const onSubmit = vi.fn();
    const initialData = {
      name: 'Test Category',
      description: 'Test Description',
    };

    render(
      <CategoryModal
        onClose={onClose}
        onSubmit={onSubmit}
        initialData={initialData}
      />
    );

    expect(screen.getByText('Edit Category')).toBeInTheDocument();
    expect(screen.getByLabelText('Category Name')).toHaveValue('Test Category');
    expect(screen.getByLabelText('Description')).toHaveValue('Test Description');
  });

  it('calls onSubmit with form data', () => {
    const onClose = vi.fn();
    const onSubmit = vi.fn();

    render(<CategoryModal onClose={onClose} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText('Category Name'), {
      target: { value: 'New Category' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'New Description' },
    });
    fireEvent.click(screen.getByText('Create'));

    expect(onSubmit).toHaveBeenCalledWith({
      name: 'New Category',
      description: 'New Description',
    });
  });

  it('calls onClose when cancel is clicked', () => {
    const onClose = vi.fn();
    const onSubmit = vi.fn();

    render(<CategoryModal onClose={onClose} onSubmit={onSubmit} />);

    fireEvent.click(screen.getByText('Cancel'));

    expect(onClose).toHaveBeenCalled();
  });
});