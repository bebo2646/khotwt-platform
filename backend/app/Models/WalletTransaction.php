<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Factories\HasFactory;

class WalletTransaction extends Model
{
    use HasFactory;

    protected $table = 'wallet_transactions';

    protected $fillable = [
        'wallet_id',
        'type', // recharge, purchase, refund
        'source_type',
        'cash_status',
        'category',
        'amount',
        'balance_before',
        'balance_after',
        'description',
        'reason',
        'receipt_reference',
        'admin_id',
        'admin_name',
        'reference_id',
        'related_transaction_id',
    ];

    protected $casts = [
        'amount' => 'decimal:2',
        'balance_before' => 'decimal:2',
        'balance_after' => 'decimal:2',
    ];

    public function wallet()
    {
        return $this->belongsTo(Wallet::class);
    }
}
